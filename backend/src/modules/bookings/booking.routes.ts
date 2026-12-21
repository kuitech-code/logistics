import { Router, type Request, type Response } from "express";
import type { PoolClient } from "pg";
import { z } from "zod";

import { database } from "../../config/database.js";
import { environment } from "../../config/environment.js";
import {
  requireAuthentication,
  requireRoles,
} from "../auth/auth.middleware.js";
import { hasOrganizationRole } from "../organizations/organization.access.js";
import { calculatePeakSegmentLoad } from "../trips/capacity.service.js";
import { canOperateTrip } from "../trips/trip.access.js";

export const bookingRouter = Router();

const bookingRequestSchema = z.object({
  pickupStopId: z.uuid(),
  deliveryStopId: z.uuid(),
  cargoCategoryCode: z.string().trim().min(2).max(64),
  description: z.string().trim().min(2).max(500),
  weightKg: z.number().int().positive().max(100_000),
  pickupInstructions: z.string().trim().max(1_000).optional(),
  deliveryInstructions: z.string().trim().max(1_000).optional(),
});

const quoteSchema = z.object({
  amountMinor: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  currency: z.literal("KES").default("KES"),
  validUntil: z.iso.datetime({ offset: true }).optional(),
});

type TripRow = {
  id: string;
  organization_id: string | null;
  transporter_user_id: string;
  status: string;
  departure_at: Date;
  booking_deadline_at: Date | null;
  available_capacity_kg: number;
};

type BookingContext = {
  id: string;
  trip_id: string;
  customer_id: string;
  status: string;
  organization_id: string | null;
  transporter_user_id: string;
  vehicle_id: string;
  driver_id: string | null;
  trip_status: string;
};

function respondError(
  response: Response,
  status: number,
  code: string,
  message: string,
): void {
  response.status(status).json({ error: { code, message } });
}

function getUuidParam(
  request: Request,
  name: string,
  response: Response,
): string | undefined {
  const parsed = z.uuid().safeParse(request.params[name]);
  if (!parsed.success) {
    respondError(response, 422, "VALIDATION_ERROR", `${name} must be a UUID`);
    return undefined;
  }
  return parsed.data;
}

async function findTripForUpdate(
  client: PoolClient,
  tripId: string,
): Promise<TripRow | undefined> {
  const result = await client.query(
    `SELECT id, organization_id, transporter_user_id, status,
            departure_at, booking_deadline_at, available_capacity_kg
       FROM trips
      WHERE id = $1 AND deleted_at IS NULL
      FOR UPDATE`,
    [tripId],
  );
  return result.rows[0] as TripRow | undefined;
}

async function findBookingContext(
  client: PoolClient,
  bookingId: string,
): Promise<BookingContext | undefined> {
  const result = await client.query(
    `SELECT b.id, b.trip_id, b.customer_id, b.status,
            t.organization_id, t.transporter_user_id, t.vehicle_id,
            t.driver_id, t.status AS trip_status
       FROM bookings b
       JOIN trips t ON t.id = b.trip_id
      WHERE b.id = $1
      FOR UPDATE OF b`,
    [bookingId],
  );
  return result.rows[0] as BookingContext | undefined;
}

async function isTripTransporter(
  client: PoolClient,
  trip: Pick<TripRow, "organization_id" | "transporter_user_id">,
  userId: string,
): Promise<boolean> {
  if (trip.organization_id) {
    return hasOrganizationRole(
      trip.organization_id,
      userId,
      ["TRANSPORT_COMPANY_OWNER", "DISPATCHER"],
      client,
    );
  }
  return trip.transporter_user_id === userId;
}

type BookingFulfilmentTransition = {
  fromStatus: "CONFIRMED" | "COLLECTED" | "DELIVERED";
  toStatus: "COLLECTED" | "DELIVERED" | "COMPLETED";
  actor: "OPERATOR" | "CUSTOMER";
  timestampColumn: "collected_at" | "delivered_at" | "completed_at";
};

async function transitionBookingFulfilment(
  request: Request,
  response: Response,
  next: import("express").NextFunction,
  transition: BookingFulfilmentTransition,
): Promise<void> {
  const bookingId = getUuidParam(request, "bookingId", response);
  if (!bookingId) return;

  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const bookingSummary = await client.query(
      `SELECT trip_id FROM bookings WHERE id = $1`,
      [bookingId],
    );
    const tripId = bookingSummary.rows[0]?.trip_id as string | undefined;
    if (!tripId) {
      await client.query("ROLLBACK");
      respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
      return;
    }

    const trip = await findTripForUpdate(client, tripId);
    const booking = await findBookingContext(client, bookingId);
    if (!trip || !booking) {
      await client.query("ROLLBACK");
      respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
      return;
    }

    const isAllowedActor =
      transition.actor === "CUSTOMER"
        ? booking.customer_id === request.auth!.userId
        : await canOperateTrip(client, booking, request.auth!.userId);
    if (!isAllowedActor) {
      await client.query("ROLLBACK");
      respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
      return;
    }
    if (transition.actor === "OPERATOR" && trip.status !== "IN_PROGRESS") {
      await client.query("ROLLBACK");
      respondError(
        response,
        409,
        "TRIP_NOT_IN_PROGRESS",
        "Cargo handover updates require an in-progress trip",
      );
      return;
    }
    if (booking.status !== transition.fromStatus) {
      await client.query("ROLLBACK");
      respondError(
        response,
        409,
        "BOOKING_STATUS_CONFLICT",
        `Booking must be ${transition.fromStatus.toLowerCase()} to transition to ${transition.toStatus.toLowerCase()}`,
      );
      return;
    }

    const result = await client.query(
      `UPDATE bookings
          SET status = $2, ${transition.timestampColumn} = now(),
              updated_at = now()
        WHERE id = $1
      RETURNING id, trip_id, customer_id, status, collected_at,
                delivered_at, completed_at`,
      [booking.id, transition.toStatus],
    );
    await client.query("COMMIT");
    response.status(200).json({ data: result.rows[0] });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
}

async function expireBookingHold(
  client: PoolClient,
  bookingId: string,
): Promise<void> {
  await client.query(
    `UPDATE capacity_reservations
        SET status = 'EXPIRED'
      WHERE booking_id = $1
        AND status = 'PENDING'
        AND expires_at <= now()`,
    [bookingId],
  );
  await client.query(
    `UPDATE bookings
        SET status = 'EXPIRED', updated_at = now()
      WHERE id = $1
        AND status IN ('PENDING', 'QUOTED')
        AND EXISTS (
          SELECT 1
            FROM capacity_reservations
           WHERE booking_id = $1 AND status = 'EXPIRED'
        )`,
    [bookingId],
  );
  await client.query(
    `UPDATE quotes
        SET status = 'EXPIRED'
      WHERE booking_id = $1 AND status = 'PENDING' AND valid_until <= now()`,
    [bookingId],
  );
  await client.query(
    `UPDATE bookings
        SET status = 'PENDING', updated_at = now()
      WHERE id = $1
        AND status = 'QUOTED'
        AND EXISTS (
          SELECT 1
            FROM capacity_reservations
           WHERE booking_id = $1
             AND status = 'PENDING'
             AND expires_at > now()
        )
        AND NOT EXISTS (
          SELECT 1
            FROM quotes
           WHERE booking_id = $1
             AND status = 'PENDING'
             AND valid_until > now()
        )`,
    [bookingId],
  );
}

async function getPeakLoad(
  client: PoolClient,
  tripId: string,
  pickupOrder: number,
  deliveryOrder: number,
): Promise<number> {
  const result = await client.query(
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
    [tripId, pickupOrder, deliveryOrder],
  );
  return calculatePeakSegmentLoad(
    pickupOrder,
    deliveryOrder,
    result.rows.map(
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
}

async function listBookings(
  customerId: string | null,
  organizationId: string | null,
) {
  return database.query(
    `SELECT b.id, b.trip_id, b.customer_id, customer.full_name AS customer_name,
            b.status, b.created_at,
            b.collected_at, b.delivered_at, b.completed_at,
            b.pickup_instructions, b.delivery_instructions,
            t.origin_text, t.destination_text, t.departure_at,
            t.status AS trip_status,
            pickup.name AS pickup_stop, delivery.name AS delivery_stop,
            cc.code AS cargo_category_code, bc.description AS cargo_description,
            bc.weight_kg, cr.status AS reservation_status,
            cr.expires_at AS reservation_expires_at,
            quote.id AS quote_id, quote.amount_minor AS quote_amount_minor,
            quote.currency AS quote_currency, quote.status AS quote_status,
            quote.valid_until AS quote_valid_until
       FROM bookings b
       JOIN trips t ON t.id = b.trip_id
       JOIN users customer ON customer.id = b.customer_id
       JOIN trip_stops pickup ON pickup.id = b.pickup_stop_id
       JOIN trip_stops delivery ON delivery.id = b.delivery_stop_id
       JOIN booking_cargo bc ON bc.booking_id = b.id
       JOIN cargo_categories cc ON cc.id = bc.category_id
       LEFT JOIN capacity_reservations cr ON cr.booking_id = b.id
       LEFT JOIN LATERAL (
         SELECT q.id, q.amount_minor, q.currency, q.status, q.valid_until
           FROM quotes q
          WHERE q.booking_id = b.id
          ORDER BY q.created_at DESC
          LIMIT 1
       ) quote ON true
      WHERE ($1::uuid IS NULL OR b.customer_id = $1)
        AND ($2::uuid IS NULL OR t.organization_id = $2)
      ORDER BY b.created_at DESC, b.id DESC`,
    [customerId, organizationId],
  );
}

async function transitionDriverDecision(
  request: Request,
  response: Response,
  next: import("express").NextFunction,
  decision: "ACCEPT" | "REJECT",
): Promise<void> {
  const bookingId = getUuidParam(request, "bookingId", response);
  if (!bookingId) return;

  const client = await database.connect();
  try {
    await client.query("BEGIN");
    const bookingSummary = await client.query(
      `SELECT trip_id
         FROM bookings
        WHERE id = $1 AND deleted_at IS NULL`,
      [bookingId],
    );
    const tripId = bookingSummary.rows[0]?.trip_id as string | undefined;
    if (!tripId) {
      await client.query("ROLLBACK");
      respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
      return;
    }

    const trip = await findTripForUpdate(client, tripId);
    const booking = await findBookingContext(client, bookingId);
    if (!trip || !booking) {
      await client.query("ROLLBACK");
      respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
      return;
    }

    const assignedDriver = booking.driver_id
      ? await client.query(
          `SELECT 1
             FROM drivers
             JOIN driver_assignments da
               ON da.driver_id = drivers.id
              AND da.vehicle_id = $3
              AND da.ended_at IS NULL
            WHERE drivers.id = $1 AND drivers.user_id = $2`,
          [booking.driver_id, request.auth!.userId, booking.vehicle_id],
        )
      : { rowCount: 0 };
    if ((assignedDriver.rowCount ?? 0) === 0) {
      await client.query("ROLLBACK");
      respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
      return;
    }
    if (trip.status !== "PUBLISHED") {
      await client.query("ROLLBACK");
      respondError(
        response,
        409,
        "TRIP_NOT_ACCEPTING_BOOKINGS",
        "Booking requests can only be decided before the trip starts",
      );
      return;
    }

    await expireBookingHold(client, booking.id);
    const bookingStatusResult = await client.query(
      `SELECT status FROM bookings WHERE id = $1`,
      [booking.id],
    );
    const status = bookingStatusResult.rows[0]?.status as string | undefined;
    if (status !== "PENDING" && status !== "QUOTED") {
      await client.query("COMMIT");
      respondError(
        response,
        409,
        "BOOKING_NOT_AWAITING_DRIVER",
        "This booking request is no longer waiting for a driver decision",
      );
      return;
    }

    const reservationResult = await client.query(
      `SELECT id, status, expires_at
         FROM capacity_reservations
        WHERE booking_id = $1
        FOR UPDATE`,
      [booking.id],
    );
    const reservation = reservationResult.rows[0] as
      { id: string; status: string; expires_at: Date } | undefined;
    if (
      !reservation ||
      reservation.status !== "PENDING" ||
      new Date(reservation.expires_at).getTime() <= Date.now()
    ) {
      await client.query(
        `UPDATE bookings SET status = 'EXPIRED', updated_at = now()
          WHERE id = $1 AND status IN ('PENDING', 'QUOTED')`,
        [booking.id],
      );
      await client.query(
        `UPDATE capacity_reservations
            SET status = 'EXPIRED'
          WHERE booking_id = $1 AND status = 'PENDING'`,
        [booking.id],
      );
      await client.query(
        `UPDATE quotes
            SET status = 'EXPIRED'
          WHERE booking_id = $1 AND status = 'PENDING'`,
        [booking.id],
      );
      await client.query("COMMIT");
      respondError(
        response,
        409,
        "BOOKING_HOLD_EXPIRED",
        "The booking request's capacity hold has expired",
      );
      return;
    }

    if (decision === "ACCEPT") {
      const confirmedReservation = await client.query(
        `UPDATE capacity_reservations
            SET status = 'CONFIRMED', confirmed_at = now()
          WHERE id = $1
        RETURNING id, status, reserved_weight_kg, expires_at, confirmed_at`,
        [reservation.id],
      );
      await client.query(
        `UPDATE quotes
            SET status = 'WITHDRAWN', responded_at = now()
          WHERE booking_id = $1 AND status = 'PENDING'`,
        [booking.id],
      );
      const bookingResult = await client.query(
        `UPDATE bookings
            SET status = 'CONFIRMED', confirmed_at = now(), updated_at = now()
          WHERE id = $1
        RETURNING id, trip_id, customer_id, status, confirmed_at`,
        [booking.id],
      );
      await client.query("COMMIT");
      response.status(200).json({
        data: {
          ...bookingResult.rows[0],
          capacityReservation: confirmedReservation.rows[0],
        },
      });
      return;
    }

    const cancelledReservation = await client.query(
      `UPDATE capacity_reservations
          SET status = 'CANCELLED', cancelled_at = now()
        WHERE id = $1
      RETURNING id, status, reserved_weight_kg, cancelled_at`,
      [reservation.id],
    );
    await client.query(
      `UPDATE quotes
          SET status = 'REJECTED', responded_at = now()
        WHERE booking_id = $1 AND status = 'PENDING'`,
      [booking.id],
    );
    const bookingResult = await client.query(
      `UPDATE bookings
          SET status = 'REJECTED', updated_at = now()
        WHERE id = $1
      RETURNING id, trip_id, customer_id, status, updated_at`,
      [booking.id],
    );
    await client.query("COMMIT");
    response.status(200).json({
      data: {
        ...bookingResult.rows[0],
        capacityReservation: cancelledReservation.rows[0],
      },
    });
  } catch (error) {
    await client.query("ROLLBACK");
    next(error);
  } finally {
    client.release();
  }
}

bookingRouter.use(requireAuthentication);

bookingRouter.get(
  "/drivers/me/bookings",
  requireRoles("DRIVER"),
  async (request, response, next) => {
    try {
      const result = await database.query(
        `SELECT b.id, b.trip_id, b.customer_id, customer.full_name AS customer_name,
                b.status, b.created_at, b.pickup_instructions, b.delivery_instructions,
                t.origin_text, t.destination_text, t.departure_at,
                t.status AS trip_status,
                pickup.name AS pickup_stop, delivery.name AS delivery_stop,
                cc.code AS cargo_category_code, bc.description AS cargo_description,
                bc.weight_kg, cr.status AS reservation_status,
                cr.expires_at AS reservation_expires_at
           FROM drivers d
           JOIN trips t ON t.driver_id = d.id AND t.deleted_at IS NULL
           JOIN driver_assignments da
             ON da.driver_id = d.id
            AND da.vehicle_id = t.vehicle_id
            AND da.ended_at IS NULL
           JOIN bookings b ON b.trip_id = t.id AND b.deleted_at IS NULL
           JOIN users customer ON customer.id = b.customer_id
           JOIN trip_stops pickup ON pickup.id = b.pickup_stop_id
           JOIN trip_stops delivery ON delivery.id = b.delivery_stop_id
           JOIN booking_cargo bc ON bc.booking_id = b.id
           JOIN cargo_categories cc ON cc.id = bc.category_id
           LEFT JOIN capacity_reservations cr ON cr.booking_id = b.id
          WHERE d.user_id = $1
            AND b.status NOT IN ('COMPLETED', 'REJECTED', 'CANCELLED', 'EXPIRED')
          ORDER BY CASE WHEN b.status IN ('PENDING', 'QUOTED') THEN 0 ELSE 1 END,
                   t.departure_at, b.created_at`,
        [request.auth!.userId],
      );
      response.status(200).json({ data: result.rows });
    } catch (error) {
      next(error);
    }
  },
);

bookingRouter.post(
  "/trips/:tripId/bookings",
  requireRoles("CUSTOMER"),
  async (request, response, next) => {
    const tripId = getUuidParam(request, "tripId", response);
    if (!tripId) return;
    const parsed = bookingRequestSchema.safeParse(request.body);
    if (!parsed.success) {
      respondError(
        response,
        422,
        "VALIDATION_ERROR",
        parsed.error.issues.map((issue) => issue.message).join("; "),
      );
      return;
    }

    const client = await database.connect();
    try {
      await client.query("BEGIN");
      const trip = await findTripForUpdate(client, tripId);
      if (!trip || trip.status !== "PUBLISHED") {
        await client.query("ROLLBACK");
        respondError(response, 404, "TRIP_NOT_FOUND", "Trip not found");
        return;
      }

      const now = Date.now();
      if (
        new Date(trip.departure_at).getTime() <= now ||
        (trip.booking_deadline_at !== null &&
          new Date(trip.booking_deadline_at).getTime() <= now)
      ) {
        await client.query("ROLLBACK");
        respondError(
          response,
          409,
          "TRIP_BOOKING_CLOSED",
          "This trip is no longer accepting booking requests",
        );
        return;
      }

      const stopsResult = await client.query(
        `SELECT id, stop_order
           FROM trip_stops
          WHERE trip_id = $1
            AND id = ANY($2::uuid[])`,
        [trip.id, [parsed.data.pickupStopId, parsed.data.deliveryStopId]],
      );
      const pickup = stopsResult.rows.find(
        (stop: { id: string }) => stop.id === parsed.data.pickupStopId,
      ) as { id: string; stop_order: number } | undefined;
      const delivery = stopsResult.rows.find(
        (stop: { id: string }) => stop.id === parsed.data.deliveryStopId,
      ) as { id: string; stop_order: number } | undefined;
      if (!pickup || !delivery || pickup.stop_order >= delivery.stop_order) {
        await client.query("ROLLBACK");
        respondError(
          response,
          422,
          "INVALID_TRIP_SEGMENT",
          "Pickup and delivery must be stops on this trip in route order",
        );
        return;
      }

      const categoryResult = await client.query(
        `SELECT id
           FROM cargo_categories
          WHERE code = $1 AND active = true`,
        [parsed.data.cargoCategoryCode],
      );
      const category = categoryResult.rows[0] as { id: number } | undefined;
      if (!category) {
        await client.query("ROLLBACK");
        respondError(
          response,
          422,
          "INVALID_CARGO_CATEGORY",
          "Choose an active cargo category",
        );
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
               WHERE trip_id = $1 AND status = 'EXPIRED'
            )`,
        [trip.id],
      );

      const peakLoadKg = await getPeakLoad(
        client,
        trip.id,
        pickup.stop_order,
        delivery.stop_order,
      );
      if (peakLoadKg + parsed.data.weightKg > trip.available_capacity_kg) {
        await client.query("ROLLBACK");
        respondError(
          response,
          409,
          "CARGO_CAPACITY_UNAVAILABLE",
          "Requested weight exceeds the available capacity on this route",
        );
        return;
      }

      const expiresAt = new Date(
        Math.min(
          now + environment.capacityReservationTtlSeconds * 1_000,
          new Date(trip.departure_at).getTime(),
          trip.booking_deadline_at
            ? new Date(trip.booking_deadline_at).getTime()
            : Number.POSITIVE_INFINITY,
        ),
      );
      if (expiresAt.getTime() <= now) {
        await client.query("ROLLBACK");
        respondError(
          response,
          409,
          "TRIP_BOOKING_CLOSED",
          "This trip is no longer accepting booking requests",
        );
        return;
      }

      const bookingResult = await client.query(
        `INSERT INTO bookings
           (trip_id, customer_id, pickup_stop_id, delivery_stop_id,
            status, pickup_instructions, delivery_instructions)
         VALUES ($1, $2, $3, $4, 'PENDING', $5, $6)
         RETURNING id, trip_id, customer_id, pickup_stop_id,
                   delivery_stop_id, status, created_at`,
        [
          trip.id,
          request.auth!.userId,
          pickup.id,
          delivery.id,
          parsed.data.pickupInstructions ?? null,
          parsed.data.deliveryInstructions ?? null,
        ],
      );
      const booking = bookingResult.rows[0] as {
        id: string;
        status: string;
      };
      await client.query(
        `INSERT INTO booking_cargo
           (booking_id, category_id, description, weight_kg)
         VALUES ($1, $2, $3, $4)`,
        [
          booking.id,
          category.id,
          parsed.data.description,
          parsed.data.weightKg,
        ],
      );
      const reservationResult = await client.query(
        `INSERT INTO capacity_reservations
           (trip_id, booking_id, customer_user_id, pickup_stop_id,
            delivery_stop_id, reserved_weight_kg, status, expires_at)
         VALUES ($1, $2, $3, $4, $5, $6, 'PENDING', $7)
         RETURNING id, status, reserved_weight_kg, expires_at`,
        [
          trip.id,
          booking.id,
          request.auth!.userId,
          pickup.id,
          delivery.id,
          parsed.data.weightKg,
          expiresAt,
        ],
      );
      await client.query("COMMIT");
      response.status(201).json({
        data: {
          ...booking,
          cargoCategoryCode: parsed.data.cargoCategoryCode,
          cargoDescription: parsed.data.description,
          weightKg: parsed.data.weightKg,
          capacityReservation: reservationResult.rows[0],
        },
      });
    } catch (error) {
      await client.query("ROLLBACK");
      next(error);
    } finally {
      client.release();
    }
  },
);

bookingRouter.post(
  "/bookings/:bookingId/accept",
  requireRoles("DRIVER"),
  async (request, response, next) => {
    await transitionDriverDecision(request, response, next, "ACCEPT");
  },
);

bookingRouter.post(
  "/bookings/:bookingId/reject",
  requireRoles("DRIVER"),
  async (request, response, next) => {
    await transitionDriverDecision(request, response, next, "REJECT");
  },
);

bookingRouter.get("/bookings", async (request, response, next) => {
  try {
    const result = await listBookings(request.auth!.userId, null);
    response.status(200).json({ data: result.rows });
  } catch (error) {
    next(error);
  }
});

bookingRouter.get(
  "/organizations/:organizationId/bookings",
  async (request, response, next) => {
    const organizationId = getUuidParam(request, "organizationId", response);
    if (!organizationId) return;
    try {
      const allowed = await hasOrganizationRole(
        organizationId,
        request.auth!.userId,
        ["TRANSPORT_COMPANY_OWNER", "DISPATCHER"],
      );
      if (!allowed) {
        respondError(
          response,
          404,
          "ORGANIZATION_NOT_FOUND",
          "Organization not found",
        );
        return;
      }
      const result = await listBookings(null, organizationId);
      response.status(200).json({ data: result.rows });
    } catch (error) {
      next(error);
    }
  },
);

bookingRouter.post(
  "/bookings/:bookingId/quotes",
  async (request, response, next) => {
    const bookingId = getUuidParam(request, "bookingId", response);
    if (!bookingId) return;
    const parsed = quoteSchema.safeParse(request.body);
    if (!parsed.success) {
      respondError(
        response,
        422,
        "VALIDATION_ERROR",
        parsed.error.issues.map((issue) => issue.message).join("; "),
      );
      return;
    }

    const client = await database.connect();
    try {
      await client.query("BEGIN");
      const bookingSummary = await client.query(
        `SELECT trip_id FROM bookings WHERE id = $1`,
        [bookingId],
      );
      const tripId = bookingSummary.rows[0]?.trip_id as string | undefined;
      if (!tripId) {
        await client.query("ROLLBACK");
        respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
        return;
      }
      const trip = await findTripForUpdate(client, tripId);
      const booking = await findBookingContext(client, bookingId);
      if (!trip || !booking) {
        await client.query("ROLLBACK");
        respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
        return;
      }
      if (!(await isTripTransporter(client, trip, request.auth!.userId))) {
        await client.query("ROLLBACK");
        respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
        return;
      }

      await expireBookingHold(client, booking.id);
      const currentBookingResult = await client.query(
        `SELECT status FROM bookings WHERE id = $1`,
        [booking.id],
      );
      if (currentBookingResult.rows[0]?.status !== "PENDING") {
        await client.query("COMMIT");
        respondError(
          response,
          409,
          "BOOKING_NOT_QUOTABLE",
          "Only an active booking request can receive a quote",
        );
        return;
      }

      const reservationResult = await client.query(
        `SELECT expires_at
           FROM capacity_reservations
          WHERE booking_id = $1 AND status = 'PENDING'
          FOR UPDATE`,
        [booking.id],
      );
      const reservation = reservationResult.rows[0] as
        { expires_at: Date } | undefined;
      if (
        !reservation ||
        new Date(reservation.expires_at).getTime() <= Date.now()
      ) {
        await client.query(
          `UPDATE bookings SET status = 'EXPIRED', updated_at = now()
            WHERE id = $1 AND status IN ('PENDING', 'QUOTED')`,
          [booking.id],
        );
        await client.query(
          `UPDATE capacity_reservations SET status = 'EXPIRED'
            WHERE booking_id = $1 AND status = 'PENDING'`,
          [booking.id],
        );
        await client.query("COMMIT");
        respondError(
          response,
          409,
          "BOOKING_HOLD_EXPIRED",
          "The booking capacity hold has expired",
        );
        return;
      }

      const validUntil = parsed.data.validUntil
        ? new Date(parsed.data.validUntil)
        : new Date(reservation.expires_at);
      if (
        validUntil.getTime() <= Date.now() ||
        validUntil.getTime() > new Date(reservation.expires_at).getTime()
      ) {
        await client.query("ROLLBACK");
        respondError(
          response,
          422,
          "INVALID_QUOTE_EXPIRY",
          "Quote expiry must be in the future and no later than the booking hold",
        );
        return;
      }

      const quoteResult = await client.query(
        `INSERT INTO quotes
           (booking_id, transporter_user_id, amount_minor, currency, valid_until)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING id, booking_id, amount_minor, currency, valid_until, status`,
        [
          booking.id,
          request.auth!.userId,
          parsed.data.amountMinor,
          parsed.data.currency,
          validUntil,
        ],
      );
      await client.query(
        `UPDATE bookings SET status = 'QUOTED', updated_at = now()
          WHERE id = $1`,
        [booking.id],
      );
      await client.query("COMMIT");
      response.status(201).json({ data: quoteResult.rows[0] });
    } catch (error) {
      await client.query("ROLLBACK");
      next(error);
    } finally {
      client.release();
    }
  },
);

bookingRouter.post(
  "/bookings/:bookingId/accept-quote",
  requireRoles("CUSTOMER"),
  async (request, response, next) => {
    const bookingId = getUuidParam(request, "bookingId", response);
    if (!bookingId) return;
    const quoteIdSchema = z.object({ quoteId: z.uuid() });
    const parsed = quoteIdSchema.safeParse(request.body);
    if (!parsed.success) {
      respondError(
        response,
        422,
        "VALIDATION_ERROR",
        parsed.error.issues.map((issue) => issue.message).join("; "),
      );
      return;
    }

    const client = await database.connect();
    try {
      await client.query("BEGIN");
      const bookingSummary = await client.query(
        `SELECT trip_id FROM bookings WHERE id = $1`,
        [bookingId],
      );
      const tripId = bookingSummary.rows[0]?.trip_id as string | undefined;
      if (!tripId) {
        await client.query("ROLLBACK");
        respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
        return;
      }
      await findTripForUpdate(client, tripId);
      const booking = await findBookingContext(client, bookingId);
      if (!booking || booking.customer_id !== request.auth!.userId) {
        await client.query("ROLLBACK");
        respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
        return;
      }

      await expireBookingHold(client, booking.id);
      const currentBookingResult = await client.query(
        `SELECT status FROM bookings WHERE id = $1`,
        [booking.id],
      );
      if (currentBookingResult.rows[0]?.status !== "QUOTED") {
        await client.query("COMMIT");
        respondError(
          response,
          409,
          "BOOKING_NOT_QUOTABLE",
          "This booking does not have an active quote to accept",
        );
        return;
      }
      const quoteResult = await client.query(
        `SELECT id, amount_minor, currency, valid_until
           FROM quotes
          WHERE id = $1 AND booking_id = $2 AND status = 'PENDING'
          FOR UPDATE`,
        [parsed.data.quoteId, booking.id],
      );
      const quote = quoteResult.rows[0] as
        | {
            id: string;
            amount_minor: number;
            currency: string;
            valid_until: Date;
          }
        | undefined;
      if (!quote || new Date(quote.valid_until).getTime() <= Date.now()) {
        await client.query(
          `UPDATE quotes SET status = 'EXPIRED'
            WHERE id = $1 AND booking_id = $2 AND status = 'PENDING'`,
          [parsed.data.quoteId, booking.id],
        );
        await client.query("COMMIT");
        respondError(
          response,
          409,
          "QUOTE_UNAVAILABLE",
          "Quote is expired or no longer pending",
        );
        return;
      }

      const reservationResult = await client.query(
        `UPDATE capacity_reservations
            SET status = 'CONFIRMED', confirmed_at = now()
          WHERE booking_id = $1
            AND status = 'PENDING'
            AND expires_at > now()
        RETURNING id`,
        [booking.id],
      );
      if (reservationResult.rowCount === 0) {
        await client.query(
          `UPDATE bookings SET status = 'EXPIRED', updated_at = now()
            WHERE id = $1`,
          [booking.id],
        );
        await client.query(
          `UPDATE quotes SET status = 'EXPIRED'
            WHERE booking_id = $1 AND status = 'PENDING'`,
          [booking.id],
        );
        await client.query("COMMIT");
        respondError(
          response,
          409,
          "BOOKING_HOLD_EXPIRED",
          "The booking capacity hold has expired",
        );
        return;
      }
      await client.query(
        `UPDATE quotes
            SET status = CASE WHEN id = $2 THEN 'ACCEPTED' ELSE 'REJECTED' END,
                responded_at = now()
          WHERE booking_id = $1 AND status = 'PENDING'`,
        [booking.id, quote.id],
      );
      const bookingResult = await client.query(
        `UPDATE bookings
            SET status = 'CONFIRMED', confirmed_at = now(), updated_at = now()
          WHERE id = $1
        RETURNING id, trip_id, customer_id, status, confirmed_at`,
        [booking.id],
      );
      await client.query("COMMIT");
      response.status(200).json({
        data: { booking: bookingResult.rows[0], quote },
      });
    } catch (error) {
      await client.query("ROLLBACK");
      next(error);
    } finally {
      client.release();
    }
  },
);

bookingRouter.post(
  "/bookings/:bookingId/collect",
  async (request, response, next) => {
    await transitionBookingFulfilment(request, response, next, {
      fromStatus: "CONFIRMED",
      toStatus: "COLLECTED",
      actor: "OPERATOR",
      timestampColumn: "collected_at",
    });
  },
);

bookingRouter.post(
  "/bookings/:bookingId/deliver",
  async (request, response, next) => {
    await transitionBookingFulfilment(request, response, next, {
      fromStatus: "COLLECTED",
      toStatus: "DELIVERED",
      actor: "OPERATOR",
      timestampColumn: "delivered_at",
    });
  },
);

bookingRouter.post(
  "/bookings/:bookingId/confirm-delivery",
  requireRoles("CUSTOMER"),
  async (request, response, next) => {
    await transitionBookingFulfilment(request, response, next, {
      fromStatus: "DELIVERED",
      toStatus: "COMPLETED",
      actor: "CUSTOMER",
      timestampColumn: "completed_at",
    });
  },
);

bookingRouter.delete(
  "/bookings/:bookingId",
  async (request, response, next) => {
    const bookingId = getUuidParam(request, "bookingId", response);
    if (!bookingId) return;
    const client = await database.connect();
    try {
      await client.query("BEGIN");
      const bookingSummary = await client.query(
        `SELECT trip_id FROM bookings WHERE id = $1`,
        [bookingId],
      );
      const tripId = bookingSummary.rows[0]?.trip_id as string | undefined;
      if (!tripId) {
        await client.query("ROLLBACK");
        respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
        return;
      }
      const trip = await findTripForUpdate(client, tripId);
      const booking = await findBookingContext(client, bookingId);
      if (!trip || !booking) {
        await client.query("ROLLBACK");
        respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
        return;
      }

      const isTransporter = await isTripTransporter(
        client,
        trip,
        request.auth!.userId,
      );
      if (!isTransporter && booking.customer_id !== request.auth!.userId) {
        await client.query("ROLLBACK");
        respondError(response, 404, "BOOKING_NOT_FOUND", "Booking not found");
        return;
      }
      if (!["PENDING", "QUOTED", "CONFIRMED"].includes(booking.status)) {
        await client.query("ROLLBACK");
        respondError(
          response,
          409,
          "BOOKING_NOT_CANCELLABLE",
          "This booking can no longer be cancelled",
        );
        return;
      }

      await client.query(
        `UPDATE bookings
            SET status = 'CANCELLED', updated_at = now()
          WHERE id = $1`,
        [booking.id],
      );
      await client.query(
        `UPDATE capacity_reservations
            SET status = 'CANCELLED', cancelled_at = now()
          WHERE booking_id = $1 AND status IN ('PENDING', 'CONFIRMED')`,
        [booking.id],
      );
      await client.query(
        `UPDATE quotes
            SET status = 'WITHDRAWN', responded_at = now()
          WHERE booking_id = $1 AND status = 'PENDING'`,
        [booking.id],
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
