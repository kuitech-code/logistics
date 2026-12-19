import crypto from "node:crypto";
import jwt from "jsonwebtoken";

import { environment } from "../../config/environment.js";
import type { AuthPrincipal, AuthTokens } from "./auth.types.js";

export function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function createOpaqueToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export function createAccessToken(principal: AuthPrincipal): string {
  return jwt.sign(
    { roles: principal.roles, type: "access" },
    environment.jwtAccessSecret,
    {
      subject: principal.userId,
      expiresIn: environment.accessTokenLifetimeSeconds,
      issuer: "logistics-api",
      audience: "logistics-web",
    },
  );
}

export function verifyAccessToken(token: string): AuthPrincipal {
  const payload = jwt.verify(token, environment.jwtAccessSecret, {
    issuer: "logistics-api",
    audience: "logistics-web",
  });

  if (
    typeof payload === "string" ||
    payload.sub === undefined ||
    payload.type !== "access"
  ) {
    throw new jwt.JsonWebTokenError("Invalid access token");
  }

  const roles = Array.isArray(payload.roles)
    ? payload.roles.filter((role): role is string => typeof role === "string")
    : [];

  return { userId: payload.sub, roles };
}

export function createAuthTokens(principal: AuthPrincipal): AuthTokens {
  return {
    accessToken: createAccessToken(principal),
    refreshToken: createOpaqueToken(),
    expiresAt:
      Math.floor(Date.now() / 1000) +
      environment.accessTokenLifetimeSeconds,
  };
}
