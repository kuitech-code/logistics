import { Router } from "express";
import { z } from "zod";

import { database } from "../../config/database.js";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { hasOrganizationRole } from "../organizations/organization.access.js";

export const transporterRouter = Router();

const createOrganizationSchema = z.object({
  name: z.string().trim().min(2).max(160),
  registrationNumber: z.string().trim().min(2).max(80).optional(),
  taxNumber: z.string().trim().min(2).max(80).optional(),
});

const inviteMemberSchema = z.object({
  email: z.email().trim().toLowerCase(),
  role: z.enum(["DISPATCHER", "DRIVER"]),
});

export const createVehicleSchema = z.object({
  registrationNumber: z
    .string()
    .trim()
    .min(3)
    .max(32)
    .transform((v) => v.toUpperCase()),
  vehicleType: z.string().trim().min(2).max(60),
  make: z.string().trim().max(80).optional(),
  model: z.string().trim().max(80).optional(),
  modelYear: z
    .number()
    .int()
    .min(1950)
    .max(new Date().getFullYear() + 1)
    .optional(),
  maxLoadKg: z.number().int().positive().max(100_000),
  maxVolumeM3: z.number().positive().max(2_000).optional(),
});

const createDriverSchema = z.object({
  licenceNumber: z.string().trim().min(3).max(80),
  licenceClass: z.string().trim().max(40).optional(),
  licenceExpiresAt: z.iso.date().optional(),
});

const assignDriverSchema = z.object({
  driverId: z.uuid(),
  vehicleId: z.uuid(),
});

transporterRouter.use(requireAuthentication);

function validationError(
  response: import("express").Response,
  fields: Record<string, string[] | undefined>,
) {
  response.status(422).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Request details are invalid",
      fields,
    },
  });
}

function handleConflict(error: unknown): string | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: string }).code === "23505"
  ) {
    return "A record with one of these unique values already exists";
  }
  return undefined;
}

transporterRouter.post("/organizations", async (request, response, next) => {
  const parsed = createOrganizationSchema.safeParse(request.body);
  if (!parsed.success) {
    validationError(response, parsed.error.flatten().fieldErrors);
    return;
  }

  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const organizationResult = await client.query(
      `INSERT INTO organizations (owner_user_id, name, registration_number, tax_number)
       VALUES ($1, $2, $3, $4)
       RETURNING id, name, registration_number, tax_number, verification_status, created_at`,
      [
        request.auth!.userId,
        parsed.data.name,
        parsed.data.registrationNumber ?? null,
        parsed.data.taxNumber ?? null,
      ],
    );
    const organization = organizationResult.rows[0];

    await client.query(
      `INSERT INTO organization_members (organization_id, user_id, status, accepted_at)
       VALUES ($1, $2, 'ACTIVE', now())`,
      [organization.id, request.auth!.userId],
    );
    await client.query(
      `INSERT INTO organization_member_roles (organization_id, user_id, role_id)
       SELECT $1, $2, id FROM roles WHERE name = 'TRANSPORT_COMPANY_OWNER'`,
      [organization.id, request.auth!.userId],
    );
    await client.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE name = 'TRANSPORT_COMPANY_OWNER'
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [request.auth!.userId],
    );
    await client.query("COMMIT");

    response.status(201).json({ data: organization });
  } catch (error) {
    await client.query("ROLLBACK");
    const message = handleConflict(error);
    if (message) {
      response.status(409).json({
        error: { code: "ORGANIZATION_EXISTS", message },
      });
      return;
    }
    next(error);
  } finally {
    client.release();
  }
});

transporterRouter.get("/organizations", async (request, response, next) => {
  try {
    const result = await database.query(
      `SELECT o.id, o.name, o.registration_number, o.tax_number,
              o.verification_status, om.status AS membership_status,
              COALESCE(
                array_agg(DISTINCT r.name) FILTER (WHERE r.name IS NOT NULL),
                ARRAY[]::text[]
              ) AS roles
         FROM organization_members om
         JOIN organizations o ON o.id = om.organization_id
         LEFT JOIN organization_member_roles omr
           ON omr.organization_id = om.organization_id
          AND omr.user_id = om.user_id
         LEFT JOIN roles r ON r.id = omr.role_id
        WHERE om.user_id = $1
          AND om.status IN ('ACTIVE', 'INVITED')
          AND o.deleted_at IS NULL
        GROUP BY o.id, om.status
        ORDER BY o.name`,
      [request.auth!.userId],
    );
    response.status(200).json({ data: result.rows });
  } catch (error) {
    next(error);
  }
});

transporterRouter.post(
  "/organizations/:organizationId/invitations",
  async (request, response, next) => {
    const parsed = inviteMemberSchema.safeParse(request.body);
    if (!parsed.success) {
      validationError(response, parsed.error.flatten().fieldErrors);
      return;
    }

    try {
      const allowed = await hasOrganizationRole(
        request.params.organizationId!,
        request.auth!.userId,
        ["TRANSPORT_COMPANY_OWNER"],
      );
      if (!allowed) {
        response.status(404).json({
          error: {
            code: "ORGANIZATION_NOT_FOUND",
            message: "Organization not found",
          },
        });
        return;
      }

      const client = await database.connect();
      try {
        await client.query("BEGIN");
        const userResult = await client.query(
          "SELECT id FROM users WHERE email = $1 AND deleted_at IS NULL",
          [parsed.data.email],
        );
        const invitedUser = userResult.rows[0] as { id: string } | undefined;
        if (!invitedUser) {
          await client.query("ROLLBACK");
          response.status(404).json({
            error: {
              code: "USER_NOT_FOUND",
              message: "The invited user must create an account first",
            },
          });
          return;
        }

        const membershipResult = await client.query(
          `INSERT INTO organization_members (organization_id, user_id, status)
           VALUES ($1, $2, 'INVITED')
           ON CONFLICT (organization_id, user_id)
           DO UPDATE SET status = 'INVITED', invited_at = now(), accepted_at = NULL
             WHERE organization_members.status IN ('INVITED', 'REMOVED')
           RETURNING user_id`,
          [request.params.organizationId, invitedUser.id],
        );
        if (membershipResult.rowCount === 0) {
          await client.query("ROLLBACK");
          response.status(409).json({
            error: {
              code: "MEMBER_ALREADY_ACTIVE",
              message: "This user is already an active organization member",
            },
          });
          return;
        }
        await client.query(
          `DELETE FROM organization_member_roles
            WHERE organization_id = $1 AND user_id = $2`,
          [request.params.organizationId, invitedUser.id],
        );
        await client.query(
          `INSERT INTO organization_member_roles (organization_id, user_id, role_id)
           SELECT $1, $2, id FROM roles WHERE name = $3
           ON CONFLICT (organization_id, user_id, role_id) DO NOTHING`,
          [request.params.organizationId, invitedUser.id, parsed.data.role],
        );
        await client.query("COMMIT");
        response.status(201).json({
          data: {
            email: parsed.data.email,
            role: parsed.data.role,
            status: "INVITED",
          },
        });
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      } finally {
        client.release();
      }
    } catch (error) {
      next(error);
    }
  },
);

transporterRouter.post(
  "/organizations/:organizationId/invitations/accept",
  async (request, response, next) => {
    try {
      const result = await database.query(
        `UPDATE organization_members
            SET status = 'ACTIVE', accepted_at = now()
          WHERE organization_id = $1
            AND user_id = $2
            AND status = 'INVITED'
        RETURNING organization_id`,
        [request.params.organizationId, request.auth!.userId],
      );
      if (result.rowCount === 0) {
        response.status(409).json({
          error: {
            code: "INVITATION_NOT_FOUND",
            message: "No pending invitation found",
          },
        });
        return;
      }
      response.status(200).json({ data: { status: "ACTIVE" } });
    } catch (error) {
      next(error);
    }
  },
);

transporterRouter.post(
  "/organizations/:organizationId/vehicles",
  async (request, response, next) => {
    const parsed = createVehicleSchema.safeParse(request.body);
    if (!parsed.success) {
      validationError(response, parsed.error.flatten().fieldErrors);
      return;
    }

    try {
      const allowed = await hasOrganizationRole(
        request.params.organizationId!,
        request.auth!.userId,
        ["TRANSPORT_COMPANY_OWNER", "DISPATCHER"],
      );
      if (!allowed) {
        response.status(404).json({
          error: {
            code: "ORGANIZATION_NOT_FOUND",
            message: "Organization not found",
          },
        });
        return;
      }

      const result = await database.query(
        `INSERT INTO vehicles
           (organization_id, owner_user_id, registration_number, vehicle_type,
            make, model, model_year, max_load_kg, max_volume_m3)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
         RETURNING id, registration_number, vehicle_type, make, model, model_year,
                   max_load_kg, max_volume_m3, verification_status, created_at`,
        [
          request.params.organizationId,
          request.auth!.userId,
          parsed.data.registrationNumber,
          parsed.data.vehicleType,
          parsed.data.make ?? null,
          parsed.data.model ?? null,
          parsed.data.modelYear ?? null,
          parsed.data.maxLoadKg,
          parsed.data.maxVolumeM3 ?? null,
        ],
      );
      response.status(201).json({ data: result.rows[0] });
    } catch (error) {
      const message = handleConflict(error);
      if (message) {
        response.status(409).json({
          error: { code: "VEHICLE_EXISTS", message },
        });
        return;
      }
      next(error);
    }
  },
);

transporterRouter.get(
  "/organizations/:organizationId/vehicles",
  async (request, response, next) => {
    try {
      const allowed = await hasOrganizationRole(
        request.params.organizationId!,
        request.auth!.userId,
        ["TRANSPORT_COMPANY_OWNER", "DISPATCHER", "DRIVER"],
      );
      if (!allowed) {
        response.status(404).json({
          error: {
            code: "ORGANIZATION_NOT_FOUND",
            message: "Organization not found",
          },
        });
        return;
      }

      const result = await database.query(
        `SELECT v.id, v.registration_number, v.vehicle_type, v.make, v.model,
                v.model_year, v.max_load_kg, v.max_volume_m3,
                v.verification_status, v.active, v.created_at
           FROM vehicles v
          WHERE v.organization_id = $1 AND v.deleted_at IS NULL
          ORDER BY v.created_at DESC`,
        [request.params.organizationId],
      );
      response.status(200).json({ data: result.rows });
    } catch (error) {
      next(error);
    }
  },
);

transporterRouter.get(
  "/organizations/:organizationId/drivers",
  async (request, response, next) => {
    try {
      const allowed = await hasOrganizationRole(
        request.params.organizationId!,
        request.auth!.userId,
        ["TRANSPORT_COMPANY_OWNER", "DISPATCHER"],
      );
      if (!allowed) {
        response.status(404).json({
          error: {
            code: "ORGANIZATION_NOT_FOUND",
            message: "Organization not found",
          },
        });
        return;
      }

      const result = await database.query(
        `SELECT DISTINCT d.id, d.user_id, u.full_name,
                d.licence_number, d.licence_class, d.licence_expires_at,
                d.verification_status,
                COALESCE(
                  array_remove(array_agg(DISTINCT da.vehicle_id), NULL::uuid),
                  ARRAY[]::uuid[]
                ) AS assigned_vehicle_ids
           FROM organization_members om
           JOIN drivers d ON d.user_id = om.user_id
           JOIN users u ON u.id = d.user_id
           LEFT JOIN organization_member_roles omr
             ON omr.organization_id = om.organization_id
            AND omr.user_id = om.user_id
           LEFT JOIN roles r ON r.id = omr.role_id
           LEFT JOIN driver_assignments da
             ON da.driver_id = d.id AND da.ended_at IS NULL
          WHERE om.organization_id = $1
            AND om.status = 'ACTIVE'
            AND (r.name = 'DRIVER' OR d.user_id = $2)
          GROUP BY d.id, u.full_name
          ORDER BY u.full_name, d.id`,
        [request.params.organizationId, request.auth!.userId],
      );
      response.status(200).json({ data: result.rows });
    } catch (error) {
      next(error);
    }
  },
);

transporterRouter.post("/drivers/me", async (request, response, next) => {
  const parsed = createDriverSchema.safeParse(request.body);
  if (!parsed.success) {
    validationError(response, parsed.error.flatten().fieldErrors);
    return;
  }

  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const result = await client.query(
      `INSERT INTO drivers (user_id, licence_number, licence_class, licence_expires_at)
       VALUES ($1, $2, $3, $4)
       RETURNING id, licence_number, licence_class, licence_expires_at,
                 verification_status, created_at`,
      [
        request.auth!.userId,
        parsed.data.licenceNumber,
        parsed.data.licenceClass ?? null,
        parsed.data.licenceExpiresAt ?? null,
      ],
    );
    await client.query(
      `INSERT INTO user_roles (user_id, role_id)
       SELECT $1, id FROM roles WHERE name = 'DRIVER'
       ON CONFLICT (user_id, role_id) DO NOTHING`,
      [request.auth!.userId],
    );
    await client.query("COMMIT");
    response.status(201).json({ data: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    const message = handleConflict(error);
    if (message) {
      response.status(409).json({
        error: { code: "DRIVER_PROFILE_EXISTS", message },
      });
      return;
    }
    next(error);
  } finally {
    client.release();
  }
});

transporterRouter.get("/drivers/me", async (request, response, next) => {
  try {
    const result = await database.query(
      `SELECT id, licence_number, licence_class, licence_expires_at,
                verification_status
           FROM drivers
          WHERE user_id = $1`,
      [request.auth!.userId],
    );
    response.status(200).json({ data: result.rows[0] ?? null });
  } catch (error) {
    next(error);
  }
});

transporterRouter.post(
  "/organizations/:organizationId/driver-assignments",
  async (request, response, next) => {
    const parsed = assignDriverSchema.safeParse(request.body);
    if (!parsed.success) {
      validationError(response, parsed.error.flatten().fieldErrors);
      return;
    }

    try {
      const allowed = await hasOrganizationRole(
        request.params.organizationId!,
        request.auth!.userId,
        ["TRANSPORT_COMPANY_OWNER", "DISPATCHER"],
      );
      if (!allowed) {
        response.status(404).json({
          error: {
            code: "ORGANIZATION_NOT_FOUND",
            message: "Organization not found",
          },
        });
        return;
      }

      const result = await database.query(
        `INSERT INTO driver_assignments (driver_id, vehicle_id)
         SELECT DISTINCT d.id, v.id
           FROM drivers d
           JOIN organization_members om
             ON om.user_id = d.user_id
            AND om.organization_id = $1
            AND om.status = 'ACTIVE'
           LEFT JOIN organization_member_roles omr
             ON omr.organization_id = om.organization_id
            AND omr.user_id = om.user_id
           LEFT JOIN roles r ON r.id = omr.role_id
           JOIN vehicles v
             ON v.id = $3
            AND v.organization_id = $1
            AND v.deleted_at IS NULL
          WHERE d.id = $2
            AND (r.name = 'DRIVER' OR d.user_id = $4)
         RETURNING id, driver_id, vehicle_id, assigned_at`,
        [
          request.params.organizationId,
          parsed.data.driverId,
          parsed.data.vehicleId,
          request.auth!.userId,
        ],
      );
      if (result.rowCount === 0) {
        response.status(422).json({
          error: {
            code: "INVALID_ASSIGNMENT",
            message:
              "Driver must be an active organization member and vehicle must belong to this organization",
          },
        });
        return;
      }
      response.status(201).json({ data: result.rows[0] });
    } catch (error) {
      const message = handleConflict(error);
      if (message) {
        response.status(409).json({
          error: { code: "ASSIGNMENT_CONFLICT", message },
        });
        return;
      }
      next(error);
    }
  },
);
