import crypto from "node:crypto";
import bcrypt from "bcryptjs";
import { Router } from "express";
import { z } from "zod";

import { database } from "../../config/database.js";
import { environment } from "../../config/environment.js";
import { requireAuthentication } from "./auth.middleware.js";
import type { AuthPrincipal } from "./auth.types.js";
import {
  createAuthTokens,
  createOpaqueToken,
  hashToken,
} from "./token.service.js";

export const authRouter = Router();

const refreshCookieName = "logistics_refresh";

const registrationSchema = z.object({
  email: z.email().trim().toLowerCase(),
  phone: z
    .string()
    .trim()
    .regex(/^(\+254|0)\d{9}$/)
    .optional(),
  password: z
    .string()
    .min(12)
    .regex(/[a-z]/)
    .regex(/[A-Z]/)
    .regex(/[0-9]/),
  fullName: z.string().trim().min(2).max(120),
});

const loginSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1),
});

function normalizeKenyanPhone(phone?: string): string | undefined {
  if (!phone) return undefined;
  return phone.startsWith("0") ? `+254${phone.slice(1)}` : phone;
}

function setRefreshCookie(response: import("express").Response, token: string) {
  response.cookie(refreshCookieName, token, {
    httpOnly: true,
    secure: environment.nodeEnv === "production",
    sameSite: "lax",
    path: "/api/v1/auth",
    maxAge: environment.refreshTokenLifetimeSeconds * 1000,
  });
}

async function getUserRoles(userId: string): Promise<string[]> {
  const result = await database.query(
    `SELECT r.name
       FROM user_roles ur
       JOIN roles r ON r.id = ur.role_id
      WHERE ur.user_id = $1`,
    [userId],
  );
  return result.rows.map((row: { name: string }) => row.name);
}

authRouter.post("/register", async (request, response, next) => {
  const parsed = registrationSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(422).json({
      error: {
        code: "VALIDATION_ERROR",
        message: "Registration details are invalid",
        fields: parsed.error.flatten().fieldErrors,
      },
    });
    return;
  }

  try {
    const passwordHash = await bcrypt.hash(parsed.data.password, 12);
    const phone = normalizeKenyanPhone(parsed.data.phone);

    const result = await database.query(
      `WITH inserted_user AS (
         INSERT INTO users (email, phone, password_hash, full_name)
         VALUES ($1, $2, $3, $4)
         RETURNING id, email, phone, full_name, account_status
       )
       INSERT INTO user_roles (user_id, role_id)
       SELECT inserted_user.id, roles.id
         FROM inserted_user
         JOIN roles ON roles.name = 'CUSTOMER'
       RETURNING (SELECT id FROM inserted_user) AS user_id,
                 (SELECT email FROM inserted_user) AS email,
                 (SELECT phone FROM inserted_user) AS phone,
                 (SELECT full_name FROM inserted_user) AS full_name,
                 (SELECT account_status FROM inserted_user) AS account_status`,
      [parsed.data.email, phone, passwordHash, parsed.data.fullName],
    );

    const user = result.rows[0] as {
      user_id: string;
      email: string;
      phone: string | null;
      full_name: string;
      account_status: string;
    };
    const roles = await getUserRoles(user.user_id);
    const tokens = createAuthTokens({ userId: user.user_id, roles });
    const familyId = crypto.randomUUID();

    await database.query(
      `INSERT INTO refresh_sessions
         (user_id, token_hash, family_id, expires_at, ip_address, user_agent)
       VALUES ($1, $2, $3, now() + ($4::text || ' seconds')::interval, $5::inet, $6)`,
      [
        user.user_id,
        hashToken(tokens.refreshToken),
        familyId,
        environment.refreshTokenLifetimeSeconds,
        request.ip ?? null,
        request.get("user-agent") ?? null,
      ],
    );

    setRefreshCookie(response, tokens.refreshToken);
    response.status(201).json({
      data: {
        accessToken: tokens.accessToken,
        expiresAt: tokens.expiresAt,
        user: {
          id: user.user_id,
          email: user.email,
          phone: user.phone,
          fullName: user.full_name,
          accountStatus: user.account_status,
          roles,
        },
      },
    });
  } catch (error) {
    const databaseError = error as { code?: string };
    if (databaseError.code === "23505") {
      response.status(409).json({
        error: { code: "ACCOUNT_EXISTS", message: "An account already exists" },
      });
      return;
    }
    next(error);
  }
});

authRouter.post("/login", async (request, response, next) => {
  const parsed = loginSchema.safeParse(request.body);
  if (!parsed.success) {
    response.status(422).json({
      error: { code: "VALIDATION_ERROR", message: "Login details are invalid" },
    });
    return;
  }

  try {
    const result = await database.query(
      `SELECT id, email, phone, full_name, password_hash, account_status
         FROM users
        WHERE email = $1 AND deleted_at IS NULL`,
      [parsed.data.email],
    );
    const user = result.rows[0] as
      | {
          id: string;
          email: string;
          phone: string | null;
          full_name: string;
          password_hash: string;
          account_status: string;
        }
      | undefined;

    if (!user || !(await bcrypt.compare(parsed.data.password, user.password_hash))) {
      response.status(401).json({
        error: { code: "INVALID_CREDENTIALS", message: "Email or password is incorrect" },
      });
      return;
    }

    if (user.account_status === "SUSPENDED" || user.account_status === "DEACTIVATED") {
      response.status(403).json({
        error: { code: "ACCOUNT_UNAVAILABLE", message: "This account is unavailable" },
      });
      return;
    }

    const roles = await getUserRoles(user.id);
    const tokens = createAuthTokens({ userId: user.id, roles });
    const familyId = crypto.randomUUID();

    await database.query(
      `INSERT INTO refresh_sessions
         (user_id, token_hash, family_id, expires_at, ip_address, user_agent)
       VALUES ($1, $2, $3, now() + ($4::text || ' seconds')::interval, $5::inet, $6)`,
      [
        user.id,
        hashToken(tokens.refreshToken),
        familyId,
        environment.refreshTokenLifetimeSeconds,
        request.ip ?? null,
        request.get("user-agent") ?? null,
      ],
    );
    await database.query(
      "UPDATE users SET last_login_at = now() WHERE id = $1",
      [user.id],
    );

    setRefreshCookie(response, tokens.refreshToken);
    response.status(200).json({
      data: {
        accessToken: tokens.accessToken,
        expiresAt: tokens.expiresAt,
        user: {
          id: user.id,
          email: user.email,
          phone: user.phone,
          fullName: user.full_name,
          accountStatus: user.account_status,
          roles,
        },
      },
    });
  } catch (error) {
    next(error);
  }
});

authRouter.post("/refresh", async (request, response, next) => {
  const refreshToken =
    (typeof request.body?.refreshToken === "string"
      ? request.body.refreshToken
      : undefined) ??
    (typeof request.cookies?.[refreshCookieName] === "string"
      ? request.cookies[refreshCookieName]
      : undefined);

  if (!refreshToken) {
    response.status(401).json({
      error: { code: "REFRESH_TOKEN_REQUIRED", message: "Refresh token is required" },
    });
    return;
  }

  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const sessionResult = await client.query(
      `SELECT rs.id, rs.user_id, rs.family_id, rs.revoked_at, rs.expires_at,
              u.deleted_at, u.account_status
         FROM refresh_sessions rs
         JOIN users u ON u.id = rs.user_id
        WHERE rs.token_hash = $1
        FOR UPDATE`,
      [hashToken(refreshToken)],
    );
    const session = sessionResult.rows[0] as
      | {
          id: string;
          user_id: string;
          family_id: string;
          revoked_at: Date | null;
          expires_at: Date;
          deleted_at: Date | null;
          account_status: string;
        }
      | undefined;

    if (!session || session.deleted_at || session.revoked_at ||
        new Date(session.expires_at).getTime() <= Date.now() ||
        session.account_status === "SUSPENDED" ||
        session.account_status === "DEACTIVATED") {
      if (session) {
        await client.query(
          `UPDATE refresh_sessions
              SET revoked_at = COALESCE(revoked_at, now())
            WHERE family_id = $1 AND revoked_at IS NULL`,
          [session.family_id],
        );
      }
      await client.query("COMMIT");
      response.clearCookie(refreshCookieName, { path: "/api/v1/auth" });
      response.status(401).json({
        error: { code: "INVALID_REFRESH_TOKEN", message: "Refresh token is invalid or expired" },
      });
      return;
    }

    await client.query(
      "UPDATE refresh_sessions SET revoked_at = now() WHERE id = $1",
      [session.id],
    );

    const rolesResult = await client.query(
      `SELECT r.name
         FROM user_roles ur
         JOIN roles r ON r.id = ur.role_id
        WHERE ur.user_id = $1`,
      [session.user_id],
    );
    const roles = rolesResult.rows.map((row: { name: string }) => row.name);
    const tokens = createAuthTokens({ userId: session.user_id, roles });

    await client.query(
      `INSERT INTO refresh_sessions
         (user_id, token_hash, family_id, expires_at, ip_address, user_agent)
       VALUES ($1, $2, $3, now() + ($4::text || ' seconds')::interval, $5::inet, $6)`,
      [
        session.user_id,
        hashToken(tokens.refreshToken),
        session.family_id,
        environment.refreshTokenLifetimeSeconds,
        request.ip ?? null,
        request.get("user-agent") ?? null,
      ],
    );
    await client.query("COMMIT");

    setRefreshCookie(response, tokens.refreshToken);
    response.status(200).json({
      data: {
        accessToken: tokens.accessToken,
        expiresAt: tokens.expiresAt,
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
});

authRouter.post("/logout", async (request, response, next) => {
  const refreshToken =
    (typeof request.body?.refreshToken === "string"
      ? request.body.refreshToken
      : undefined) ??
    (typeof request.cookies?.[refreshCookieName] === "string"
      ? request.cookies[refreshCookieName]
      : undefined);

  try {
    if (refreshToken) {
      await database.query(
        "UPDATE refresh_sessions SET revoked_at = COALESCE(revoked_at, now()) WHERE token_hash = $1",
        [hashToken(refreshToken)],
      );
    }
    response.clearCookie(refreshCookieName, { path: "/api/v1/auth" });
    response.status(204).send();
  } catch (error) {
    next(error);
  }
});

authRouter.get("/me", requireAuthentication, async (request, response, next) => {
  try {
    const result = await database.query(
      `SELECT id, email, phone, full_name, account_status
         FROM users
        WHERE id = $1 AND deleted_at IS NULL`,
      [request.auth?.userId],
    );
    const user = result.rows[0] as
      | {
          id: string;
          email: string;
          phone: string | null;
          full_name: string;
          account_status: string;
        }
      | undefined;

    if (!user) {
      response.status(404).json({
        error: { code: "USER_NOT_FOUND", message: "User not found" },
      });
      return;
    }

    response.status(200).json({
      data: {
        id: user.id,
        email: user.email,
        phone: user.phone,
        fullName: user.full_name,
        accountStatus: user.account_status,
        roles: request.auth?.roles ?? [],
      },
    });
  } catch (error) {
    next(error);
  }
});
