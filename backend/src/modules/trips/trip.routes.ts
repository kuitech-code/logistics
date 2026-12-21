import { Router } from "express";
import type { PoolClient } from "pg";
import { z } from "zod";

import { database } from "../../config/database.js";
import { environment } from "../../config/environment.js";
import { requireAuthentication } from "../auth/auth.middleware.js";
import { hasOrganizationRole } from "../organizations/organization.access.js";
import { canOperateTrip } from "./trip.access.js";
import { calculatePeakSegmentLoad } from "./capacity.service.js";

export const tripRouter = Router();

const coordinateSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});

const tripStopSchema = z
  .object({
    name: z.string().trim().min(2).max(160),
    location: coordinateSchema.optional(),
    arrivalAt: z.iso.datetime({ offset: true }).optional(),
    departureAt: z.iso.datetime({ offset: true }).optional(),
  })
  .superRefine((stop, context) => {
    if (
      stop.arrivalAt &&
      stop.departureAt &&
      Date.parse(stop.departureAt) < Date.parse(stop.arrivalAt)
    ) {
      context.addIssue({
        code: "custom",
        path: ["departureAt"],
        message: "Stop departure must not be before arrival",
      });
    }
  });

export const createTripSchema = z
  .object({
    vehicleId: z.uuid(),
    driverId: z.uuid().optional(),
    departureAt: z.iso.datetime({ offset: true }),
    estimatedArrivalAt: z.iso.datetime({ offset: true }),
    bookingDeadlineAt: z.iso.datetime({ offset: true }).optional(),
    availableCapacityKg: z.number().int().positive().max(100_000),
    stops: z.array(tripStopSchema).min(2).max(30),
  })
  .superRefine((trip, context) => {
    if (Date.parse(trip.estimatedArrivalAt) <= Date.parse(trip.departureAt)) {
      context.addIssue({
        code: "custom",
        path: ["estimatedArrivalAt"],
        message: "Estimated arrival must be after departure",
      });
    }
    if (
      trip.bookingDeadlineAt &&
      Date.parse(trip.bookingDeadlineAt) >= Date.parse(trip.departureAt)
    ) {
      context.addIssue({
        code: "custom",
        path: ["bookingDeadlineAt"],
        message: "Booking deadline must be before departure",
      });
    }

    let previousStopTime = Date.parse(trip.departureAt);
    const estimatedArrival = Date.parse(trip.estimatedArrivalAt);
    trip.stops.forEach((stop, index) => {
      const arrival = stop.arrivalAt ? Date.parse(stop.arrivalAt) : undefined;
      const departure = stop.departureAt
        ? Date.parse(stop.departureAt)
        : arrival;

      if (arrival !== undefined && arrival > estimatedArrival) {
        context.addIssue({
          code: "custom",
          path: ["stops", index, "arrivalAt"],
          message: "Stop arrival must not be after the estimated trip arrival",
        });
      }
      if (departure !== undefined && departure > estimatedArrival) {
        context.addIssue({
          code: "custom",
          path: ["stops", index, "departureAt"],
          message:
            "Stop departure must not be after the estimated trip arrival",
        });
      }
      if (arrival !== undefined && arrival < previousStopTime) {
        context.addIssue({
          code: "custom",
          path: ["stops", index, "arrivalAt"],
          message: "Stop times must follow the trip route in order",
        });
      }
      if (departure !== undefined && departure < previousStopTime) {
        context.addIssue({
          code: "custom",
          path: ["stops", index, "departureAt"],
          message: "Stop times must follow the trip route in order",
        });
      }
      if (departure !== undefined) previousStopTime = departure;
      else if (arrival !== undefined) previousStopTime = arrival;
    });
  });

const createReservationSchema = z.object({
  pickupStopId: z.uuid(),
  deliveryStopId: z.uuid(),
  reservedWeightKg: z.number().int().positive().max(100_000),
});

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});

export const tripSearchSchema = z
  .object({
    origin: z.string().trim().min(1).max(160).optional(),
    destination: z.string().trim().min(1).max(160).optional(),
    departureFrom: z.iso.datetime({ offset: true }).optional(),
    departureTo: z.iso.datetime({ offset: true }).optional(),
    minCapacityKg: z.coerce.number().int().positive().max(100_000).optional(),
    page: z.coerce.number().int().min(1).default(1),
    pageSize: z.coerce.number().int().min(1).max(100).default(20),
  })
  .superRefine((filters, context) => {
    if (
      filters.departureFrom &&
      filters.departureTo &&
      Date.parse(filters.departureTo) < Date.parse(filters.departureFrom)
    ) {
      context.addIssue({
        code: "custom",
        path: ["departureTo"],
        message: "End of departure range must be after its start",
      });
    }
  });

function respondValidationError(
  response: import("express").Response,
  fields: Record<string, string[] | undefined>,
): void {
  response.status(422).json({
    error: {
      code: "VALIDATION_ERROR",
      message: "Request details are invalid",
      fields,
    },
  });
}

function respondNotFound(response: import("express").Response): void {
  response.status(404).json({
    error: { code: "TRIP_NOT_FOUND", message: "Trip not found" },
  });
}

function requireUuidParams(...names: string[]) {
  return (
    request: import("express").Request,
    response: import("express").Response,
    next: import("express").NextFunction,
  ): void => {
    const invalid = names.find(
      (name) => !z.uuid().safeParse(request.params[name]).success,
    );
    if (invalid) {
      respondValidationError(response, { [invalid]: ["Must be a valid UUID"] });
      return;
    }
    next();
  };
}

function getRouteParam(
  request: import("express").Request,
  name: string,
): string {
  const value = request.params[name];
  if (typeof value !== "string") {
    throw new Error(`Expected route parameter "${name}"`);
  }
  return value;
}

tripRouter.get("/trips", async (request, response, next) => {
  const parsed = tripSearchSchema.safeParse(request.query);
  if (!parsed.success) {
    respondValidationError(response, parsed.error.flatten().fieldErrors);
    return;
  }

  const {
    origin,
    destination,
    departureFrom,
    departureTo,
    minCapacityKg,
    page,
    pageSize,
  } = parsed.data;
  try {
    const result = await database.query(
      `SELECT t.id, t.origin_text AS origin, t.destination_text AS destination,
              t.departure_at, t.estimated_arrival_at, t.available_capacity_kg,
              t.booking_deadline_at, t.status, t.published_at,
              v.registration_number, v.vehicle_type,
              v.verification_status AS vehicle_verification_status,
              COALESCE(o.name, transporter.full_name) AS transporter_name,
              o.verification_status AS organization_verification_status,
              COALESCE(
                (
                  SELECT json_agg(
                    json_build_object(
                      'id', stop.id,
                      'name', stop.name,
                      'stopOrder', stop.stop_order
                    )
                    ORDER BY stop.stop_order
                  )
                    FROM trip_stops stop
                   WHERE stop.trip_id = t.id
                ),
                '[]'::json
              ) AS stops,
              count(*) OVER()::integer AS total_count
         FROM trips t
         JOIN vehicles v ON v.id = t.vehicle_id
         JOIN users transporter ON transporter.id = t.transporter_user_id
         LEFT JOIN organizations o
           ON o.id = t.organization_id
          AND o.deleted_at IS NULL
        WHERE t.status = 'PUBLISHED'
          AND t.departure_at > now()
          AND t.deleted_at IS NULL
          AND v.active = true
          AND v.deleted_at IS NULL
          AND (t.organization_id IS NULL OR o.id IS NOT NULL)
          AND (o.id IS NULL OR o.verification_status <> 'SUSPENDED')
          AND ($1::text IS NULL OR t.origin_text ILIKE '%' || $1 || '%')
          AND ($2::text IS NULL OR t.destination_text ILIKE '%' || $2 || '%')
          AND ($3::timestamptz IS NULL OR t.departure_at >= $3)
          AND ($4::timestamptz IS NULL OR t.departure_at <= $4)
          AND ($5::integer IS NULL OR t.available_capacity_kg >= $5)
        ORDER BY t.departure_at ASC, t.id ASC
        LIMIT $6 OFFSET $7`,
      [
        origin ?? null,
        destination ?? null,
        departureFrom ?? null,
        departureTo ?? null,
        minCapacityKg ?? null,
        pageSize,
        (page - 1) * pageSize,
      ],
    );
    const total = result.rows[0]?.total_count ?? 0;
    response.status(200).json({
      data: result.rows.map(({ total_count: _totalCount, ...trip }) => trip),
      pagination: { page, pageSize, total },
    });
  } catch (error) {
    next(error);
  }
});

tripRouter.use(requireAuthentication);

tripRouter.post(
  "/organizations/:organizationId/trips",
  requireUuidParams("organizationId"),
  async (request, response, next) => {
    const parsed = createTripSchema.safeParse(request.body);
    if (!parsed.success) {
      respondValidationError(response, parsed.error.flatten().fieldErrors);
      return;
    }

    const organizationId = getRouteParam(request, "organizationId");
    const userId = request.auth!.userId;
    const allowed = await hasOrganizationRole(organizationId, userId, [
      "TRANSPORT_COMPANY_OWNER",
      "DISPATCHER",
    ]);
    if (!allowed) {
      response.status(404).json({
        error: {
          code: "ORGANIZATION_NOT_FOUND",
          message: "Organization not found",
        },
      });
      return;
    }

    const { stops } = parsed.data;
    const origin = stops[0]!;
    const destination = stops[stops.length - 1]!;
    const client = await database.connect();
    try {
      await client.query("BEGIN");
      const vehicleResult = await client.query(
        `SELECT max_load_kg, active
           FROM vehicles
          WHERE id = $1
            AND organization_id = $2
            AND deleted_at IS NULL
          FOR UPDATE`,
        [parsed.data.vehicleId, organizationId],
      );
      const vehicle = vehicleResult.rows[0] as
        { max_load_kg: number; active: boolean } | undefined;

      if (!vehicle || !vehicle.active) {
        await client.query("ROLLBACK");
        response.status(422).json({
          error: {
            code: "INVALID_VEHICLE",
            message: "Vehicle is inactive or is not part of this organization",
          },
        });
        return;
      }
      if (parsed.data.availableCapacityKg > vehicle.max_load_kg) {
        await client.query("ROLLBACK");
        response.status(422).json({
          error: {
            code: "CAPACITY_EXCEEDS_VEHICLE_LIMIT",
            message: "Trip capacity cannot exceed the vehicle's permitted load",
          },
        });
        return;
      }

      if (parsed.data.driverId) {
        const driverResult = await client.query(
          `SELECT 1
             FROM driver_assignments da
             JOIN drivers d ON d.id = da.driver_id
             JOIN organization_members om ON om.user_id = d.user_id
            WHERE da.driver_id = $1
              AND da.vehicle_id = $2
              AND da.ended_at IS NULL
              AND om.organization_id = $3
              AND om.status = 'ACTIVE'
            LIMIT 1`,
          [parsed.data.driverId, parsed.data.vehicleId, organizationId],
        );
        if (driverResult.rowCount === 0) {
          await client.query("ROLLBACK");
          response.status(422).json({
            error: {
              code: "INVALID_DRIVER",
              message:
                "Driver must be actively assigned to this vehicle and organization",
            },
          });
          return;
        }
      }

      const tripResult = await client.query(
        `INSERT INTO trips
           (organization_id, transporter_user_id, vehicle_id, driver_id,
            origin_location, origin_text, destination_location, destination_text,
            departure_at, estimated_arrival_at, available_capacity_kg,
            booking_deadline_at)
         VALUES (
           $1, $2, $3, $4,
           CASE WHEN $5::double precision IS NULL THEN NULL
             ELSE ST_SetSRID(ST_MakePoint($5, $6), 4326)::geography END,
           $7,
           CASE WHEN $8::double precision IS NULL THEN NULL
             ELSE ST_SetSRID(ST_MakePoint($8, $9), 4326)::geography END,
           $10, $11, $12, $13, $14
         )
         RETURNING id, status, origin_text, destination_text, departure_at,
                   estimated_arrival_at, available_capacity_kg, created_at`,
        [
          organizationId,
          userId,
          parsed.data.vehicleId,
          parsed.data.driverId ?? null,
          origin.location?.longitude ?? null,
          origin.location?.latitude ?? null,
          origin.name,
          destination.location?.longitude ?? null,
          destination.location?.latitude ?? null,
          destination.name,
          parsed.data.departureAt,
          parsed.data.estimatedArrivalAt,
          parsed.data.availableCapacityKg,
          parsed.data.bookingDeadlineAt ?? null,
        ],
      );
      const trip = tripResult.rows[0] as { id: string; status: string };

      for (const [index, stop] of stops.entries()) {
        await client.query(
          `INSERT INTO trip_stops
             (trip_id, stop_order, name, location,
              planned_arrival_at, planned_departure_at)
           VALUES (
             $1, $2, $3,
             CASE WHEN $4::double precision IS NULL THEN NULL
               ELSE ST_SetSRID(ST_MakePoint($4, $5), 4326)::geography END,
             $6, $7
           )`,
          [
            trip.id,
            index + 1,
            stop.name,
            stop.location?.longitude ?? null,
            stop.location?.latitude ?? null,
            stop.arrivalAt ?? null,
            stop.departureAt ?? null,
          ],
        );
      }

      await client.query(
        `INSERT INTO trip_status_history (trip_id, from_status, to_status, changed_by)
         VALUES ($1, NULL, 'DRAFT', $2)`,
        [trip.id, userId],
      );
      await client.query("COMMIT");
      response.status(201).json({ data: trip });
    } catch (error) {
      await client.query("ROLLBACK");
      next(error);
    } finally {
      client.release();
    }
  },
);

tripRouter.get(
  "/organizations/:organizationId/trips",
  requireUuidParams("organizationId"),
  async (request, response, next) => {
    const parsed = paginationSchema.safeParse(request.query);
    if (!parsed.success) {
      respondValidationError(response, parsed.error.flatten().fieldErrors);
      return;
    }

    try {
      const allowed = await hasOrganizationRole(
        getRouteParam(request, "organizationId"),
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

      const { page, pageSize } = parsed.data;
      const result = await database.query(
        `SELECT t.id, t.status, t.origin_text, t.destination_text,
                t.departure_at, t.estimated_arrival_at,
                t.available_capacity_kg, t.booking_deadline_at,
                t.vehicle_id, t.driver_id, t.created_at,
                count(*) OVER()::integer AS total_count
           FROM trips t
          WHERE t.organization_id = $1 AND t.deleted_at IS NULL
          ORDER BY t.departure_at DESC, t.id DESC
          LIMIT $2 OFFSET $3`,
        [
          getRouteParam(request, "organizationId"),
          pageSize,
          (page - 1) * pageSize,
        ],
      );
      const total = result.rows[0]?.total_count ?? 0;
      response.status(200).json({
        data: result.rows.map(({ total_count: _totalCount, ...trip }) => trip),
        pagination: { page, pageSize, total },
      });
    } catch (error) {
      next(error);
    }
  },
);

tripRouter.post(
  "/organizations/:organizationId/trips/:tripId/publish",
  requireUuidParams("organizationId", "tripId"),
  async (request, response, next) => {
    const organizationId = getRouteParam(request, "organizationId");
    const userId = request.auth!.userId;
    try {
      const allowed = await hasOrganizationRole(organizationId, userId, [
        "TRANSPORT_COMPANY_OWNER",
        "DISPATCHER",
      ]);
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
        const tripResult = await client.query(
          `SELECT id, vehicle_id, driver_id, departure_at,
                  estimated_arrival_at, booking_deadline_at,
                  available_capacity_kg, status
             FROM trips
            WHERE id = $1
              AND organization_id = $2
              AND deleted_at IS NULL
            FOR UPDATE`,
          [getRouteParam(request, "tripId"), organizationId],
        );
        const trip = tripResult.rows[0] as
          | {
              id: string;
              vehicle_id: string;
              driver_id: string | null;
              departure_at: Date;
              estimated_arrival_at: Date;
              booking_deadline_at: Date | null;
              available_capacity_kg: number;
              status: string;
            }
          | undefined;

        if (!trip) {
          await client.query("ROLLBACK");
          respondNotFound(response);
          return;
        }
        if (trip.status !== "DRAFT") {
          await client.query("ROLLBACK");
          response.status(409).json({
            error: {
              code: "TRIP_NOT_DRAFT",
              message: "Only draft trips can be published",
            },
          });
          return;
        }
        if (
          new Date(trip.departure_at).getTime() <= Date.now() ||
          (trip.booking_deadline_at !== null &&
            new Date(trip.booking_deadline_at).getTime() <= Date.now())
        ) {
          await client.query("ROLLBACK");
          response.status(422).json({
            error: {
              code: "TRIP_DATES_EXPIRED",
              message:
                "Trip departure and booking deadline must be in the future",
            },
          });
          return;
        }
        if (!trip.driver_id) {
          await client.query("ROLLBACK");
          response.status(422).json({
            error: {
              code: "TRIP_DRIVER_REQUIRED",
              message: "Assign a driver before publishing this trip",
            },
          });
          return;
        }

        const vehicleResult = await client.query(
          `SELECT id, active, max_load_kg
             FROM vehicles
            WHERE id = $1 AND organization_id = $2 AND deleted_at IS NULL
            FOR UPDATE`,
          [trip.vehicle_id, organizationId],
        );
        const vehicle = vehicleResult.rows[0] as
          { id: string; active: boolean; max_load_kg: number } | undefined;
        if (
          !vehicle ||
          !vehicle.active ||
          trip.available_capacity_kg > vehicle.max_load_kg
        ) {
          await client.query("ROLLBACK");
          response.status(409).json({
            error: {
              code: "TRIP_VEHICLE_UNAVAILABLE",
              message:
                "Trip vehicle is unavailable or its capacity has changed",
            },
          });
          return;
        }

        const scheduleConflict = await client.query(
          `SELECT id
             FROM trips
            WHERE vehicle_id = $1
              AND id <> $2
              AND status IN ('PUBLISHED', 'IN_PROGRESS')
              AND deleted_at IS NULL
              AND departure_at < $4::timestamptz
              AND COALESCE(estimated_arrival_at, departure_at) > $3::timestamptz
            LIMIT 1`,
          [
            trip.vehicle_id,
            trip.id,
            trip.departure_at,
            trip.estimated_arrival_at,
          ],
        );
        if (scheduleConflict.rowCount !== 0) {
          await client.query("ROLLBACK");
          response.status(409).json({
            error: {
              code: "VEHICLE_SCHEDULE_CONFLICT",
              message: "This vehicle already has a trip during that time",
            },
          });
          return;
        }

        const driverResult = await client.query(
          `SELECT 1
             FROM driver_assignments da
             JOIN drivers d ON d.id = da.driver_id
            WHERE da.driver_id = $1
              AND da.vehicle_id = $2
              AND da.ended_at IS NULL
              AND (
                d.licence_expires_at IS NULL
                OR d.licence_expires_at >= $3::timestamptz::date
              )
            LIMIT 1`,
          [trip.driver_id, trip.vehicle_id, trip.departure_at],
        );
        if (driverResult.rowCount === 0) {
          await client.query("ROLLBACK");
          response.status(409).json({
            error: {
              code: "TRIP_DRIVER_UNAVAILABLE",
              message:
                "Assigned driver is no longer active or their licence expires before departure",
            },
          });
          return;
        }

        const publishedResult = await client.query(
          `UPDATE trips
              SET status = 'PUBLISHED', published_at = now()
            WHERE id = $1
          RETURNING id, status, origin_text, destination_text, departure_at,
                    estimated_arrival_at, available_capacity_kg, published_at`,
          [trip.id],
        );
        await client.query(
          `INSERT INTO trip_status_history (trip_id, from_status, to_status, changed_by)
           VALUES ($1, 'DRAFT', 'PUBLISHED', $2)`,
          [trip.id, userId],
        );
        await client.query("COMMIT");
        response.status(200).json({ data: publishedResult.rows[0] });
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

async function expireOpenTripBookings(
  client: PoolClient,
  tripId: string,
): Promise<void> {
  await client.query(
    `UPDATE capacity_reservations
        SET status = 'EXPIRED'
      WHERE trip_id = $1 AND status = 'PENDING'`,
    [tripId],
  );
  await client.query(
    `UPDATE bookings
        SET status = 'EXPIRED', updated_at = now()
      WHERE trip_id = $1 AND status IN ('PENDING', 'QUOTED')`,
    [tripId],
  );
  await client.query(
    `UPDATE quotes
        SET status = 'EXPIRED'
      WHERE status = 'PENDING'
        AND booking_id IN (
          SELECT id FROM bookings WHERE trip_id = $1
        )`,
    [tripId],
  );
}

async function transitionTripStatus(
  request: import("express").Request,
  response: import("express").Response,
  next: import("express").NextFunction,
  fromStatus: "PUBLISHED" | "IN_PROGRESS",
  toStatus: "IN_PROGRESS" | "COMPLETED",
): Promise<void> {
  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const tripResult = await client.query(
      `SELECT id, organization_id, transporter_user_id, vehicle_id,
              driver_id, status
         FROM trips
        WHERE id = $1 AND deleted_at IS NULL
        FOR UPDATE`,
      [getRouteParam(request, "tripId")],
    );
    const trip = tripResult.rows[0] as
      | {
          id: string;
          organization_id: string | null;
          transporter_user_id: string;
          vehicle_id: string;
          driver_id: string | null;
          status: string;
        }
      | undefined;

    if (!trip) {
      await client.query("ROLLBACK");
      respondNotFound(response);
      return;
    }

    if (!(await canOperateTrip(client, trip, request.auth!.userId))) {
      await client.query("ROLLBACK");
      response.status(404).json({
        error: {
          code: "TRIP_NOT_FOUND",
          message: "Trip not found",
        },
      });
      return;
    }

    if (trip.status !== fromStatus) {
      await client.query("ROLLBACK");
      response.status(409).json({
        error: {
          code: "TRIP_STATUS_CONFLICT",
          message: `Trip must be ${fromStatus.toLowerCase()} to transition to ${toStatus.toLowerCase()}`,
        },
      });
      return;
    }

    if (toStatus === "IN_PROGRESS") {
      await expireOpenTripBookings(client, trip.id);
    }

    if (toStatus === "COMPLETED") {
      await expireOpenTripBookings(client, trip.id);
      const outstandingBookings = await client.query(
        `SELECT 1
           FROM bookings
          WHERE trip_id = $1
            AND status NOT IN (
              'DELIVERED', 'COMPLETED', 'CANCELLED', 'REJECTED', 'EXPIRED'
            )
          LIMIT 1`,
        [trip.id],
      );
      if (outstandingBookings.rowCount !== 0) {
        await client.query("COMMIT");
        response.status(409).json({
          error: {
            code: "TRIP_DELIVERY_PENDING",
            message:
              "Complete delivery of all confirmed bookings before completing the trip",
          },
        });
        return;
      }
    }

    const updatedTrip = await client.query(
      `UPDATE trips
          SET status = $2
        WHERE id = $1
      RETURNING id, status, origin_text, destination_text,
                departure_at, estimated_arrival_at`,
      [trip.id, toStatus],
    );
    await client.query(
      `INSERT INTO trip_status_history (trip_id, from_status, to_status, changed_by)
       VALUES ($1, $2, $3, $4)`,
      [trip.id, fromStatus, toStatus, request.auth!.userId],
    );
    await client.query("COMMIT");
    response.status(200).json({ data: updatedTrip.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
}

tripRouter.post(
  "/trips/:tripId/start",
  requireUuidParams("tripId"),
  async (request, response, next) => {
    await transitionTripStatus(
      request,
      response,
      next,
      "PUBLISHED",
      "IN_PROGRESS",
    );
  },
);

tripRouter.post(
  "/trips/:tripId/complete",
  requireUuidParams("tripId"),
  async (request, response, next) => {
    await transitionTripStatus(
      request,
      response,
      next,
      "IN_PROGRESS",
      "COMPLETED",
    );
  },
);

tripRouter.post(
  "/trips/:tripId/capacity-reservations",
  requireUuidParams("tripId"),
  async (request, response, next) => {
    const parsed = createReservationSchema.safeParse(request.body);
    if (!parsed.success) {
      respondValidationError(response, parsed.error.flatten().fieldErrors);
      return;
    }

    const client = await database.connect();
    try {
      await client.query("BEGIN");
      const tripResult = await client.query(
        `SELECT id, available_capacity_kg, status, departure_at, booking_deadline_at
         FROM trips
        WHERE id = $1 AND deleted_at IS NULL
        FOR UPDATE`,
        [getRouteParam(request, "tripId")],
      );
      const trip = tripResult.rows[0] as
        | {
            id: string;
            available_capacity_kg: number;
            status: string;
            departure_at: Date;
            booking_deadline_at: Date | null;
          }
        | undefined;
      if (!trip || trip.status !== "PUBLISHED") {
        await client.query("ROLLBACK");
        respondNotFound(response);
        return;
      }
      if (
        new Date(trip.departure_at).getTime() <= Date.now() ||
        (trip.booking_deadline_at !== null &&
          new Date(trip.booking_deadline_at).getTime() <= Date.now())
      ) {
        await client.query("ROLLBACK");
        response.status(409).json({
          error: {
            code: "TRIP_BOOKING_CLOSED",
            message: "This trip is no longer accepting capacity requests",
          },
        });
        return;
      }

      const stopResult = await client.query(
        `SELECT id, stop_order
         FROM trip_stops
        WHERE trip_id = $1 AND id = ANY($2::uuid[])`,
        [trip.id, [parsed.data.pickupStopId, parsed.data.deliveryStopId]],
      );
      const pickup = stopResult.rows.find(
        (stop: { id: string }) => stop.id === parsed.data.pickupStopId,
      ) as { id: string; stop_order: number } | undefined;
      const delivery = stopResult.rows.find(
        (stop: { id: string }) => stop.id === parsed.data.deliveryStopId,
      ) as { id: string; stop_order: number } | undefined;

      if (!pickup || !delivery || pickup.stop_order >= delivery.stop_order) {
        await client.query("ROLLBACK");
        response.status(422).json({
          error: {
            code: "INVALID_TRIP_SEGMENT",
            message:
              "Pickup and delivery must be stops on this trip in route order",
          },
        });
        return;
      }

      await client.query(
        `UPDATE capacity_reservations
          SET status = 'EXPIRED'
        WHERE trip_id = $1
          AND status = 'PENDING'
          AND expires_at <= now()`,
        [trip.id],
      );
      await client.query(
        `UPDATE bookings
            SET status = 'EXPIRED', updated_at = now()
          WHERE status IN ('PENDING', 'QUOTED')
            AND id IN (
              SELECT booking_id
                FROM capacity_reservations
               WHERE trip_id = $1
                 AND booking_id IS NOT NULL
                 AND status = 'EXPIRED'
            )`,
        [trip.id],
      );
      const existingResult = await client.query(
        `SELECT cr.reserved_weight_kg, cr.status, cr.expires_at,
              pickup.stop_order AS pickup_order,
              delivery.stop_order AS delivery_order
         FROM capacity_reservations cr
         JOIN trip_stops pickup ON pickup.id = cr.pickup_stop_id
         JOIN trip_stops delivery ON delivery.id = cr.delivery_stop_id
        WHERE cr.trip_id = $1
          AND cr.status IN ('PENDING', 'CONFIRMED')
          AND (cr.status = 'CONFIRMED' OR cr.expires_at > now())
          AND pickup.stop_order < $3
          AND delivery.stop_order > $2`,
        [trip.id, pickup.stop_order, delivery.stop_order],
      );
      const peakLoadKg = calculatePeakSegmentLoad(
        pickup.stop_order,
        delivery.stop_order,
        existingResult.rows.map(
          (row: {
            reserved_weight_kg: number;
            status: "PENDING" | "CONFIRMED";
            expires_at: Date | null;
            pickup_order: number;
            delivery_order: number;
          }) => ({
            pickupOrder: row.pickup_order,
            deliveryOrder: row.delivery_order,
            reservedWeightKg: row.reserved_weight_kg,
            status: row.status,
            expiresAt: row.expires_at ? new Date(row.expires_at) : null,
          }),
        ),
      );

      if (
        peakLoadKg + parsed.data.reservedWeightKg >
        trip.available_capacity_kg
      ) {
        await client.query("ROLLBACK");
        response.status(409).json({
          error: {
            code: "CARGO_CAPACITY_UNAVAILABLE",
            message:
              "Requested weight exceeds the available capacity on this route",
          },
        });
        return;
      }

      const now = Date.now();
      const expiryCandidates = [
        now + environment.capacityReservationTtlSeconds * 1000,
        new Date(trip.departure_at).getTime(),
        trip.booking_deadline_at
          ? new Date(trip.booking_deadline_at).getTime()
          : Number.POSITIVE_INFINITY,
      ];
      const expiresAt = new Date(Math.min(...expiryCandidates));
      if (expiresAt.getTime() <= now) {
        await client.query("ROLLBACK");
        response.status(409).json({
          error: {
            code: "TRIP_BOOKING_CLOSED",
            message: "This trip is no longer accepting capacity requests",
          },
        });
        return;
      }

      const reservationResult = await client.query(
        `INSERT INTO capacity_reservations
         (trip_id, customer_user_id, pickup_stop_id, delivery_stop_id,
          reserved_weight_kg, status, expires_at)
       VALUES ($1, $2, $3, $4, $5, 'PENDING', $6)
       RETURNING id, trip_id, pickup_stop_id, delivery_stop_id,
                 reserved_weight_kg, status, expires_at`,
        [
          trip.id,
          request.auth!.userId,
          pickup.id,
          delivery.id,
          parsed.data.reservedWeightKg,
          expiresAt,
        ],
      );
      await client.query("COMMIT");
      response.status(201).json({ data: reservationResult.rows[0] });
    } catch (error) {
      await client.query("ROLLBACK");
      next(error);
    } finally {
      client.release();
    }
  },
);

tripRouter.post(
  "/trips/:tripId/capacity-reservations/:reservationId/confirm",
  requireUuidParams("tripId", "reservationId"),
  async (request, response, next) => {
    const client = await database.connect();
    try {
      await client.query("BEGIN");
      const tripResult = await client.query(
        `SELECT id, organization_id
           FROM trips
          WHERE id = $1 AND deleted_at IS NULL
          FOR UPDATE`,
        [getRouteParam(request, "tripId")],
      );
      const trip = tripResult.rows[0] as
        { id: string; organization_id: string | null } | undefined;
      if (!trip || !trip.organization_id) {
        await client.query("ROLLBACK");
        respondNotFound(response);
        return;
      }

      const allowed = await hasOrganizationRole(
        trip.organization_id,
        request.auth!.userId,
        ["TRANSPORT_COMPANY_OWNER", "DISPATCHER"],
        client,
      );
      if (!allowed) {
        await client.query("ROLLBACK");
        response.status(404).json({
          error: {
            code: "TRIP_NOT_FOUND",
            message: "Trip not found",
          },
        });
        return;
      }

      const result = await client.query(
        `UPDATE capacity_reservations
            SET status = 'CONFIRMED', confirmed_at = now()
          WHERE id = $1
            AND trip_id = $2
            AND booking_id IS NULL
            AND status = 'PENDING'
            AND expires_at > now()
        RETURNING id, trip_id, pickup_stop_id, delivery_stop_id,
                  reserved_weight_kg, status, confirmed_at`,
        [getRouteParam(request, "reservationId"), trip.id],
      );
      if (result.rowCount === 0) {
        await client.query(
          `UPDATE capacity_reservations
              SET status = 'EXPIRED'
            WHERE id = $1
              AND trip_id = $2
              AND status = 'PENDING'
              AND expires_at <= now()`,
          [getRouteParam(request, "reservationId"), trip.id],
        );
        await client.query(
          `UPDATE bookings
            SET status = 'EXPIRED', updated_at = now()
          WHERE id IN (
            SELECT booking_id
              FROM capacity_reservations
             WHERE id = $1 AND status = 'EXPIRED'
          )
            AND status IN ('PENDING', 'QUOTED')`,
          [getRouteParam(request, "reservationId")],
        );
        await client.query("COMMIT");
        response.status(409).json({
          error: {
            code: "RESERVATION_UNAVAILABLE",
            message: "Reservation is expired or no longer pending",
          },
        });
        return;
      }
      await client.query("COMMIT");
      response.status(200).json({ data: result.rows[0] });
    } catch (error) {
      await client.query("ROLLBACK");
      next(error);
    } finally {
      client.release();
    }
  },
);

tripRouter.delete(
  "/trips/:tripId/capacity-reservations/:reservationId",
  requireUuidParams("tripId", "reservationId"),
  async (request, response, next) => {
    const client = await database.connect();
    try {
      await client.query("BEGIN");
      const tripResult = await client.query(
        `SELECT id, organization_id
           FROM trips
          WHERE id = $1 AND deleted_at IS NULL
          FOR UPDATE`,
        [getRouteParam(request, "tripId")],
      );
      const trip = tripResult.rows[0] as
        { id: string; organization_id: string | null } | undefined;
      if (!trip) {
        await client.query("ROLLBACK");
        respondNotFound(response);
        return;
      }

      const reservationResult = await client.query(
        `SELECT id, booking_id, customer_user_id, status
           FROM capacity_reservations
          WHERE id = $1 AND trip_id = $2
          FOR UPDATE`,
        [getRouteParam(request, "reservationId"), trip.id],
      );
      const reservation = reservationResult.rows[0] as
        | {
            id: string;
            booking_id: string | null;
            customer_user_id: string | null;
            status: string;
          }
        | undefined;
      if (!reservation) {
        await client.query("ROLLBACK");
        respondNotFound(response);
        return;
      }
      if (reservation.booking_id !== null) {
        await client.query("ROLLBACK");
        response.status(409).json({
          error: {
            code: "BOOKING_CANCELLATION_REQUIRED",
            message: "Cancel the booking to release its capacity hold",
          },
        });
        return;
      }

      const isTransporter =
        trip.organization_id !== null &&
        (await hasOrganizationRole(
          trip.organization_id,
          request.auth!.userId,
          ["TRANSPORT_COMPANY_OWNER", "DISPATCHER"],
          client,
        ));
      const isCustomer = reservation.customer_user_id === request.auth!.userId;
      if (!isTransporter && !isCustomer) {
        await client.query("ROLLBACK");
        response.status(404).json({
          error: {
            code: "RESERVATION_NOT_FOUND",
            message: "Reservation not found",
          },
        });
        return;
      }
      if (
        reservation.status !== "PENDING" &&
        !(isTransporter && reservation.status === "CONFIRMED")
      ) {
        await client.query("ROLLBACK");
        response.status(409).json({
          error: {
            code: "RESERVATION_NOT_CANCELLABLE",
            message:
              "Only pending reservations can be cancelled by the requester",
          },
        });
        return;
      }

      await client.query(
        `UPDATE capacity_reservations
            SET status = 'CANCELLED', cancelled_at = now()
          WHERE id = $1`,
        [reservation.id],
      );
      await client.query("COMMIT");
      response.status(204).send();
    } catch (error) {
      await client.query("ROLLBACK");
      next(error);
    } finally {
      client.release();
    }
  },
);
