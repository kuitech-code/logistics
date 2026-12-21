import crypto from "node:crypto";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

import { app } from "../../app.js";
import { database } from "../../config/database.js";
import { createAccessToken } from "../auth/token.service.js";

const integrationEnabled = process.env.RUN_DATABASE_INTEGRATION === "true";

type Fixture = {
  organizationId: string;
  ownerUserId: string;
  driverUserId: string;
  customerUserId: string;
  vehicleId: string;
  driverId: string;
  tripId: string;
  stopIds: string[];
  ownerToken: string;
  driverToken: string;
  customerToken: string;
};

describe.skipIf(!integrationEnabled)("PostGIS trip API integration", () => {
  let fixture: Fixture | undefined;

  function getFixture(): Fixture {
    if (!fixture) throw new Error("Integration fixture was not initialized");
    return fixture;
  }

  function getThreeStops(): [string, string, string] {
    const [origin, intermediate, destination] = getFixture().stopIds;
    if (!origin || !intermediate || !destination) {
      throw new Error("Expected a trip with three stops");
    }
    return [origin, intermediate, destination];
  }

  beforeEach(async () => {
    const client = await database.connect();
    let ownerUserId: string;
    let driverUserId: string;
    let customerUserId: string;
    let organizationId: string;
    let vehicleId: string;
    let driverId: string;

    try {
      await client.query("BEGIN");

      const ownerResult = await client.query(
        `INSERT INTO users (email, password_hash, full_name, account_status)
         VALUES ($1, 'integration-test-hash', 'Integration Owner', 'ACTIVE')
         RETURNING id`,
        [`owner-${crypto.randomUUID()}@integration.test`],
      );
      const driverUserResult = await client.query(
        `INSERT INTO users (email, password_hash, full_name, account_status)
         VALUES ($1, 'integration-test-hash', 'Integration Driver', 'ACTIVE')
         RETURNING id`,
        [`driver-${crypto.randomUUID()}@integration.test`],
      );
      const customerResult = await client.query(
        `INSERT INTO users (email, password_hash, full_name, account_status)
         VALUES ($1, 'integration-test-hash', 'Integration Customer', 'ACTIVE')
         RETURNING id`,
        [`customer-${crypto.randomUUID()}@integration.test`],
      );
      ownerUserId = ownerResult.rows[0].id as string;
      driverUserId = driverUserResult.rows[0].id as string;
      customerUserId = customerResult.rows[0].id as string;

      const organizationResult = await client.query(
        `INSERT INTO organizations (owner_user_id, name)
         VALUES ($1, $2)
         RETURNING id`,
        [ownerUserId, `Integration Org ${crypto.randomUUID()}`],
      );
      organizationId = organizationResult.rows[0].id as string;

      await client.query(
        `INSERT INTO organization_members (organization_id, user_id, status, accepted_at)
         VALUES ($1, $2, 'ACTIVE', now()), ($1, $3, 'ACTIVE', now())`,
        [organizationId, ownerUserId, driverUserId],
      );
      await client.query(
        `INSERT INTO organization_member_roles (organization_id, user_id, role_id)
         SELECT $1::uuid, $2::uuid, id FROM roles WHERE name = 'TRANSPORT_COMPANY_OWNER'
         UNION ALL
         SELECT $1::uuid, $3::uuid, id FROM roles WHERE name = 'DRIVER'`,
        [organizationId, ownerUserId, driverUserId],
      );

      const vehicleResult = await client.query(
        `INSERT INTO vehicles
           (organization_id, owner_user_id, registration_number, vehicle_type, max_load_kg)
         VALUES ($1, $2, $3, 'LORRY', 10000)
         RETURNING id`,
        [organizationId, ownerUserId, `INT-${crypto.randomUUID().slice(0, 8)}`],
      );
      vehicleId = vehicleResult.rows[0].id as string;

      const driverResult = await client.query(
        `INSERT INTO drivers (user_id, licence_number, licence_class, licence_expires_at)
         VALUES ($1, $2, 'C', '2099-12-31')
         RETURNING id`,
        [driverUserId, `LIC-${crypto.randomUUID()}`],
      );
      driverId = driverResult.rows[0].id as string;
      await client.query(
        `INSERT INTO driver_assignments (driver_id, vehicle_id)
         VALUES ($1, $2)`,
        [driverId, vehicleId],
      );

      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }

    const ownerToken = createAccessToken({
      userId: ownerUserId!,
      roles: ["TRANSPORT_COMPANY_OWNER"],
    });
    const driverToken = createAccessToken({
      userId: driverUserId!,
      roles: ["DRIVER"],
    });
    const customerToken = createAccessToken({
      userId: customerUserId!,
      roles: ["CUSTOMER"],
    });
    fixture = {
      organizationId: organizationId!,
      ownerUserId: ownerUserId!,
      driverUserId: driverUserId!,
      customerUserId: customerUserId!,
      vehicleId: vehicleId!,
      driverId: driverId!,
      tripId: "",
      stopIds: [],
      ownerToken,
      driverToken,
      customerToken,
    };

    const departure = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const estimatedArrival = new Date(departure.getTime() + 7 * 60 * 60 * 1000);
    const bookingDeadline = new Date(departure.getTime() - 2 * 60 * 60 * 1000);
    const tripResponse = await request(app)
      .post(`/api/v1/organizations/${fixture.organizationId}/trips`)
      .set("Authorization", `Bearer ${fixture.ownerToken}`)
      .send({
        vehicleId,
        driverId,
        departureAt: departure.toISOString(),
        estimatedArrivalAt: estimatedArrival.toISOString(),
        bookingDeadlineAt: bookingDeadline.toISOString(),
        availableCapacityKg: 10_000,
        stops: [
          {
            name: "Nyahururu",
            location: { latitude: 0.035, longitude: 36.36 },
          },
          { name: "Nakuru" },
          { name: "Nairobi" },
        ],
      });
    expect(tripResponse.status).toBe(201);
    fixture.tripId = tripResponse.body.data.id as string;

    const stopResult = await database.query(
      `SELECT id
         FROM trip_stops
        WHERE trip_id = $1
        ORDER BY stop_order`,
      [fixture.tripId],
    );
    fixture.stopIds = stopResult.rows.map((row: { id: string }) => row.id);

    const publishResponse = await request(app)
      .post(
        `/api/v1/organizations/${fixture.organizationId}/trips/${fixture.tripId}/publish`,
      )
      .set("Authorization", `Bearer ${fixture.ownerToken}`);
    expect(publishResponse.status).toBe(200);
  });

  afterEach(async () => {
    if (!fixture) return;
    const current = fixture;
    fixture = undefined;

    const client = await database.connect();
    try {
      await client.query("BEGIN");
      await client.query(
        `DELETE FROM capacity_reservations
          WHERE trip_id IN (SELECT id FROM trips WHERE organization_id = $1)`,
        [current.organizationId],
      );
      await client.query(
        `DELETE FROM trip_status_history
          WHERE trip_id IN (SELECT id FROM trips WHERE organization_id = $1)`,
        [current.organizationId],
      );
      await client.query(
        `DELETE FROM bookings
          WHERE trip_id IN (SELECT id FROM trips WHERE organization_id = $1)`,
        [current.organizationId],
      );
      await client.query(`DELETE FROM trips WHERE organization_id = $1`, [
        current.organizationId,
      ]);
      await client.query(
        `DELETE FROM driver_assignments
          WHERE vehicle_id IN (SELECT id FROM vehicles WHERE organization_id = $1)`,
        [current.organizationId],
      );
      await client.query(
        `DELETE FROM drivers WHERE user_id = ANY($1::uuid[])`,
        [[current.ownerUserId, current.driverUserId, current.customerUserId]],
      );
      await client.query(`DELETE FROM vehicles WHERE organization_id = $1`, [
        current.organizationId,
      ]);
      await client.query(`DELETE FROM organizations WHERE id = $1`, [
        current.organizationId,
      ]);
      await client.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [
        [current.ownerUserId, current.driverUserId, current.customerUserId],
      ]);
      await client.query("COMMIT");
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  });

  it("applies PostGIS and creates the trip lifecycle schema", async () => {
    const result = await database.query(
      `SELECT PostGIS_Full_Version() AS postgis_version,
              to_regclass('public.trip_status_history') AS history_table,
              to_regclass('public.capacity_reservations') AS reservation_table`,
    );

    expect(result.rows[0].postgis_version).toContain("POSTGIS");
    expect(result.rows[0].history_table).toBe("trip_status_history");
    expect(result.rows[0].reservation_table).toBe("capacity_reservations");
  });

  it("publishes an organization trip and returns it in public search", async () => {
    const current = getFixture();
    const response = await request(app)
      .get("/api/v1/trips")
      .query({ origin: "Nyahururu", destination: "Nairobi" });

    expect(response.status).toBe(200);
    expect(response.body.pagination.total).toBeGreaterThan(0);
    const listedTrip = response.body.data.find(
      (trip: { id: string }) => trip.id === current.tripId,
    ) as
      { stops: { id: string; name: string; stopOrder: number }[] } | undefined;
    expect(listedTrip).toBeDefined();
    expect(listedTrip?.stops).toHaveLength(3);
    expect(listedTrip?.stops.map((stop) => stop.id)).toEqual(current.stopIds);
    expect(listedTrip?.stops.map((stop) => stop.name)).toEqual([
      "Nyahururu",
      "Nakuru",
      "Nairobi",
    ]);
    expect(listedTrip?.stops.map((stop) => stop.stopOrder)).toEqual([1, 2, 3]);
  });

  it("allocates separate route segments independently and rejects overlapping excess", async () => {
    const current = getFixture();
    const [origin, intermediate, destination] = getThreeStops();
    const createReservation = (
      pickupStopId: string,
      deliveryStopId: string,
      reservedWeightKg: number,
    ) =>
      request(app)
        .post(`/api/v1/trips/${current.tripId}/capacity-reservations`)
        .set("Authorization", `Bearer ${current.customerToken}`)
        .send({ pickupStopId, deliveryStopId, reservedWeightKg });

    const firstLeg = await createReservation(origin, intermediate, 7_000);
    const secondLeg = await createReservation(intermediate, destination, 7_000);
    const overlapping = await createReservation(origin, destination, 4_000);

    expect(firstLeg.status).toBe(201);
    expect(secondLeg.status).toBe(201);
    expect(overlapping.status).toBe(409);
    expect(overlapping.body.error.code).toBe("CARGO_CAPACITY_UNAVAILABLE");
  });

  it("serializes concurrent reservations to prevent segment overbooking", async () => {
    const current = getFixture();
    const [origin, , destination] = getThreeStops();
    const createReservation = () =>
      request(app)
        .post(`/api/v1/trips/${current.tripId}/capacity-reservations`)
        .set("Authorization", `Bearer ${current.customerToken}`)
        .send({
          pickupStopId: origin,
          deliveryStopId: destination,
          reservedWeightKg: 6_000,
        });

    const responses = await Promise.all([
      createReservation(),
      createReservation(),
    ]);

    expect(responses.map((response) => response.status).sort()).toEqual([
      201, 409,
    ]);
  });

  it("does not allow another account to publish the organization's trip", async () => {
    const current = getFixture();
    const unauthorizedToken = createAccessToken({
      userId: current.customerUserId,
      roles: ["CUSTOMER"],
    });

    const response = await request(app)
      .post(
        `/api/v1/organizations/${current.organizationId}/trips/${current.tripId}/publish`,
      )
      .set("Authorization", `Bearer ${unauthorizedToken}`);

    expect(response.status).toBe(404);
  });

  it("starts and completes a trip with authorized actors and records each transition", async () => {
    const current = getFixture();
    const customerStart = await request(app)
      .post(`/api/v1/trips/${current.tripId}/start`)
      .set("Authorization", `Bearer ${current.customerToken}`);
    expect(customerStart.status).toBe(404);

    const earlyCompletion = await request(app)
      .post(`/api/v1/trips/${current.tripId}/complete`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(earlyCompletion.status).toBe(409);
    expect(earlyCompletion.body.error.code).toBe("TRIP_STATUS_CONFLICT");

    const startResponse = await request(app)
      .post(`/api/v1/trips/${current.tripId}/start`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(startResponse.status).toBe(200);
    expect(startResponse.body.data.status).toBe("IN_PROGRESS");

    const repeatedStart = await request(app)
      .post(`/api/v1/trips/${current.tripId}/start`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(repeatedStart.status).toBe(409);

    const completeResponse = await request(app)
      .post(`/api/v1/trips/${current.tripId}/complete`)
      .set("Authorization", `Bearer ${current.driverToken}`);
    expect(completeResponse.status).toBe(200);
    expect(completeResponse.body.data.status).toBe("COMPLETED");

    const history = await database.query(
      `SELECT from_status, to_status, changed_by
         FROM trip_status_history
        WHERE trip_id = $1
        ORDER BY id`,
      [current.tripId],
    );
    expect(
      history.rows.map(
        (row: {
          from_status: string | null;
          to_status: string;
          changed_by: string;
        }) => [row.from_status, row.to_status, row.changed_by],
      ),
    ).toEqual([
      [null, "DRAFT", current.ownerUserId],
      ["DRAFT", "PUBLISHED", current.ownerUserId],
      ["PUBLISHED", "IN_PROGRESS", current.ownerUserId],
      ["IN_PROGRESS", "COMPLETED", current.driverUserId],
    ]);
  });

  it("allows a truck owner to register and assign themselves as the driver", async () => {
    const current = getFixture();
    const driverProfile = await request(app)
      .post("/api/v1/drivers/me")
      .set("Authorization", `Bearer ${current.ownerToken}`)
      .send({
        licenceNumber: `OWNER-LIC-${crypto.randomUUID()}`,
        licenceClass: "C",
      });
    expect(driverProfile.status).toBe(201);
    const ownerDriverId = driverProfile.body.data.id as string;

    const initialDrivers = await request(app)
      .get(`/api/v1/organizations/${current.organizationId}/drivers`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(initialDrivers.status).toBe(200);
    expect(
      initialDrivers.body.data.some(
        (driver: { id: string }) => driver.id === ownerDriverId,
      ),
    ).toBe(true);

    const assignment = await request(app)
      .post(
        `/api/v1/organizations/${current.organizationId}/driver-assignments`,
      )
      .set("Authorization", `Bearer ${current.ownerToken}`)
      .send({ driverId: ownerDriverId, vehicleId: current.vehicleId });
    expect(assignment.status).toBe(201);

    const driversWithAssignment = await request(app)
      .get(`/api/v1/organizations/${current.organizationId}/drivers`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    const ownerDriver = driversWithAssignment.body.data.find(
      (driver: { id: string }) => driver.id === ownerDriverId,
    ) as { assigned_vehicle_ids: string[] } | undefined;
    expect(ownerDriver?.assigned_vehicle_ids).toContain(current.vehicleId);

    const unauthorizedDriverList = await request(app)
      .get(`/api/v1/organizations/${current.organizationId}/drivers`)
      .set("Authorization", `Bearer ${current.customerToken}`);
    expect(unauthorizedDriverList.status).toBe(404);
  });

  it("lets a transporter invite an existing account to onboard as a driver", async () => {
    const current = getFixture();
    const customer = await database.query(
      `SELECT email FROM users WHERE id = $1`,
      [current.customerUserId],
    );
    const email = customer.rows[0].email as string;

    const invitation = await request(app)
      .post(`/api/v1/organizations/${current.organizationId}/invitations`)
      .set("Authorization", `Bearer ${current.ownerToken}`)
      .send({ email, role: "DRIVER" });
    expect(invitation.status).toBe(201);
    expect(invitation.body.data.status).toBe("INVITED");

    const acceptance = await request(app)
      .post(
        `/api/v1/organizations/${current.organizationId}/invitations/accept`,
      )
      .set("Authorization", `Bearer ${current.customerToken}`);
    expect(acceptance.status).toBe(200);

    const profile = await request(app)
      .post("/api/v1/drivers/me")
      .set("Authorization", `Bearer ${current.customerToken}`)
      .send({
        licenceNumber: `INVITED-LIC-${crypto.randomUUID()}`,
        licenceClass: "C",
      });
    expect(profile.status).toBe(201);

    const currentProfile = await request(app)
      .get("/api/v1/drivers/me")
      .set("Authorization", `Bearer ${current.customerToken}`);
    expect(currentProfile.status).toBe(200);
    expect(currentProfile.body.data.id).toBe(profile.body.data.id);

    const organizationDrivers = await request(app)
      .get(`/api/v1/organizations/${current.organizationId}/drivers`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(
      organizationDrivers.body.data.some(
        (driver: { id: string }) => driver.id === profile.body.data.id,
      ),
    ).toBe(true);
  });

  it("creates a booking request, issues a quote, and confirms held capacity", async () => {
    const current = getFixture();
    const [origin, , destination] = getThreeStops();
    const bookingResponse = await request(app)
      .post(`/api/v1/trips/${current.tripId}/bookings`)
      .set("Authorization", `Bearer ${current.customerToken}`)
      .send({
        pickupStopId: origin,
        deliveryStopId: destination,
        cargoCategoryCode: "FURNITURE",
        description: "Two-seater sofa",
        weightKg: 2_500,
        pickupInstructions: "Call on arrival",
      });

    expect(bookingResponse.status).toBe(201);
    const bookingId = bookingResponse.body.data.id as string;
    expect(bookingResponse.body.data.capacityReservation.status).toBe(
      "PENDING",
    );
    expect(bookingResponse.body.data.weightKg).toBe(2_500);

    const customerBookings = await request(app)
      .get("/api/v1/bookings")
      .set("Authorization", `Bearer ${current.customerToken}`);
    const organizationBookings = await request(app)
      .get(`/api/v1/organizations/${current.organizationId}/bookings`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(
      customerBookings.body.data.some(
        (booking: { id: string }) => booking.id === bookingId,
      ),
    ).toBe(true);
    expect(
      organizationBookings.body.data.some(
        (booking: { id: string }) => booking.id === bookingId,
      ),
    ).toBe(true);

    const unauthorizedOrganizationBookings = await request(app)
      .get(`/api/v1/organizations/${current.organizationId}/bookings`)
      .set("Authorization", `Bearer ${current.customerToken}`);
    expect(unauthorizedOrganizationBookings.status).toBe(404);

    const unauthorizedQuote = await request(app)
      .post(`/api/v1/bookings/${bookingId}/quotes`)
      .set("Authorization", `Bearer ${current.customerToken}`)
      .send({ amountMinor: 125_000 });
    expect(unauthorizedQuote.status).toBe(404);

    const quoteResponse = await request(app)
      .post(`/api/v1/bookings/${bookingId}/quotes`)
      .set("Authorization", `Bearer ${current.ownerToken}`)
      .send({ amountMinor: 125_000 });
    expect(quoteResponse.status).toBe(201);
    expect(quoteResponse.body.data.currency).toBe("KES");

    const acceptResponse = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept-quote`)
      .set("Authorization", `Bearer ${current.customerToken}`)
      .send({ quoteId: quoteResponse.body.data.id });
    expect(acceptResponse.status).toBe(200);
    expect(acceptResponse.body.data.booking.status).toBe("CONFIRMED");

    const startTrip = await request(app)
      .post(`/api/v1/trips/${current.tripId}/start`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(startTrip.status).toBe(200);

    const unauthorizedCollection = await request(app)
      .post(`/api/v1/bookings/${bookingId}/collect`)
      .set("Authorization", `Bearer ${current.customerToken}`);
    expect(unauthorizedCollection.status).toBe(404);

    const collected = await request(app)
      .post(`/api/v1/bookings/${bookingId}/collect`)
      .set("Authorization", `Bearer ${current.driverToken}`);
    expect(collected.status).toBe(200);
    expect(collected.body.data.status).toBe("COLLECTED");

    const delivered = await request(app)
      .post(`/api/v1/bookings/${bookingId}/deliver`)
      .set("Authorization", `Bearer ${current.driverToken}`);
    expect(delivered.status).toBe(200);
    expect(delivered.body.data.status).toBe("DELIVERED");

    const confirmedDelivery = await request(app)
      .post(`/api/v1/bookings/${bookingId}/confirm-delivery`)
      .set("Authorization", `Bearer ${current.customerToken}`);
    expect(confirmedDelivery.status).toBe(200);
    expect(confirmedDelivery.body.data.status).toBe("COMPLETED");

    const completeTrip = await request(app)
      .post(`/api/v1/trips/${current.tripId}/complete`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(completeTrip.status).toBe(200);
    expect(completeTrip.body.data.status).toBe("COMPLETED");

    const persistedState = await database.query(
      `SELECT b.status AS booking_status,
              cr.status AS reservation_status,
              q.status AS quote_status
         FROM bookings b
         JOIN capacity_reservations cr ON cr.booking_id = b.id
         JOIN quotes q ON q.booking_id = b.id
        WHERE b.id = $1`,
      [bookingId],
    );
    expect(persistedState.rows[0]).toEqual({
      booking_status: "COMPLETED",
      reservation_status: "CONFIRMED",
      quote_status: "ACCEPTED",
    });
  });

  it("lets the assigned driver accept or reject requests and release rejected capacity", async () => {
    const current = getFixture();
    const [origin, , destination] = getThreeStops();
    const createBooking = (description: string, weightKg: number) =>
      request(app)
        .post(`/api/v1/trips/${current.tripId}/bookings`)
        .set("Authorization", `Bearer ${current.customerToken}`)
        .send({
          pickupStopId: origin,
          deliveryStopId: destination,
          cargoCategoryCode: "HOUSEHOLD_GOODS",
          description,
          weightKg,
        });

    const acceptedRequest = await createBooking("Kitchen supplies", 1_200);
    const rejectedRequest = await createBooking("Office chairs", 800);
    expect(acceptedRequest.status).toBe(201);
    expect(rejectedRequest.status).toBe(201);
    const acceptedBookingId = acceptedRequest.body.data.id as string;
    const rejectedBookingId = rejectedRequest.body.data.id as string;

    const driverInbox = await request(app)
      .get("/api/v1/drivers/me/bookings")
      .set("Authorization", `Bearer ${current.driverToken}`);
    expect(driverInbox.status).toBe(200);
    expect(driverInbox.body.data).toHaveLength(2);
    expect(
      driverInbox.body.data
        .map(
          (booking: { cargo_description: string }) => booking.cargo_description,
        )
        .sort(),
    ).toEqual(["Kitchen supplies", "Office chairs"]);

    const ownerDecision = await request(app)
      .post(`/api/v1/bookings/${acceptedBookingId}/accept`)
      .set("Authorization", `Bearer ${current.ownerToken}`);
    expect(ownerDecision.status).toBe(403);

    const unassignedDriverToken = createAccessToken({
      userId: current.ownerUserId,
      roles: ["DRIVER"],
    });
    const unassignedDriverDecision = await request(app)
      .post(`/api/v1/bookings/${acceptedBookingId}/accept`)
      .set("Authorization", `Bearer ${unassignedDriverToken}`);
    expect(unassignedDriverDecision.status).toBe(404);

    const acceptResponse = await request(app)
      .post(`/api/v1/bookings/${acceptedBookingId}/accept`)
      .set("Authorization", `Bearer ${current.driverToken}`);
    expect(acceptResponse.status).toBe(200);
    expect(acceptResponse.body.data.status).toBe("CONFIRMED");
    expect(acceptResponse.body.data.capacityReservation.status).toBe(
      "CONFIRMED",
    );

    const rejectResponse = await request(app)
      .post(`/api/v1/bookings/${rejectedBookingId}/reject`)
      .set("Authorization", `Bearer ${current.driverToken}`);
    expect(rejectResponse.status).toBe(200);
    expect(rejectResponse.body.data.status).toBe("REJECTED");
    expect(rejectResponse.body.data.capacityReservation.status).toBe(
      "CANCELLED",
    );

    const persistedState = await database.query(
      `SELECT b.status AS booking_status, cr.status AS reservation_status
         FROM bookings b
         JOIN capacity_reservations cr ON cr.booking_id = b.id
        WHERE b.id = ANY($1::uuid[])
         ORDER BY array_position($1::uuid[], b.id)`,
      [[acceptedBookingId, rejectedBookingId]],
    );
    expect(
      persistedState.rows.map(
        (row: { booking_status: string; reservation_status: string }) => [
          row.booking_status,
          row.reservation_status,
        ],
      ),
    ).toEqual([
      ["CONFIRMED", "CONFIRMED"],
      ["REJECTED", "CANCELLED"],
    ]);
  });

  it("blocks trip completion until every confirmed booking is delivered", async () => {
    const current = getFixture();
    const [origin, , destination] = getThreeStops();
    const bookingResponse = await request(app)
      .post(`/api/v1/trips/${current.tripId}/bookings`)
      .set("Authorization", `Bearer ${current.customerToken}`)
      .send({
        pickupStopId: origin,
        deliveryStopId: destination,
        cargoCategoryCode: "FURNITURE",
        description: "Desk",
        weightKg: 700,
      });
    expect(bookingResponse.status).toBe(201);
    const bookingId = bookingResponse.body.data.id as string;
    const quoteResponse = await request(app)
      .post(`/api/v1/bookings/${bookingId}/quotes`)
      .set("Authorization", `Bearer ${current.ownerToken}`)
      .send({ amountMinor: 45_000 });
    expect(quoteResponse.status).toBe(201);
    const acceptResponse = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept-quote`)
      .set("Authorization", `Bearer ${current.customerToken}`)
      .send({ quoteId: quoteResponse.body.data.id });
    expect(acceptResponse.status).toBe(200);

    const startTrip = await request(app)
      .post(`/api/v1/trips/${current.tripId}/start`)
      .set("Authorization", `Bearer ${current.driverToken}`);
    expect(startTrip.status).toBe(200);
    const completion = await request(app)
      .post(`/api/v1/trips/${current.tripId}/complete`)
      .set("Authorization", `Bearer ${current.ownerToken}`);

    expect(completion.status).toBe(409);
    expect(completion.body.error.code).toBe("TRIP_DELIVERY_PENDING");
    const trip = await database.query(
      `SELECT status FROM trips WHERE id = $1`,
      [current.tripId],
    );
    expect(trip.rows[0].status).toBe("IN_PROGRESS");
  });

  it("cancels a booking and releases its pending capacity hold", async () => {
    const current = getFixture();
    const [origin, , destination] = getThreeStops();
    const bookingResponse = await request(app)
      .post(`/api/v1/trips/${current.tripId}/bookings`)
      .set("Authorization", `Bearer ${current.customerToken}`)
      .send({
        pickupStopId: origin,
        deliveryStopId: destination,
        cargoCategoryCode: "FURNITURE",
        description: "Dining table",
        weightKg: 1_000,
      });

    expect(bookingResponse.status).toBe(201);
    const bookingId = bookingResponse.body.data.id as string;
    const cancelResponse = await request(app)
      .delete(`/api/v1/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${current.customerToken}`);
    expect(cancelResponse.status).toBe(204);

    const persistedState = await database.query(
      `SELECT b.status AS booking_status, cr.status AS reservation_status
         FROM bookings b
         JOIN capacity_reservations cr ON cr.booking_id = b.id
        WHERE b.id = $1`,
      [bookingId],
    );
    expect(persistedState.rows[0]).toEqual({
      booking_status: "CANCELLED",
      reservation_status: "CANCELLED",
    });
  });

  it("applies segment capacity limits to booking requests", async () => {
    const current = getFixture();
    const [origin, intermediate, destination] = getThreeStops();
    const createBooking = (
      pickupStopId: string,
      deliveryStopId: string,
      weightKg: number,
    ) =>
      request(app)
        .post(`/api/v1/trips/${current.tripId}/bookings`)
        .set("Authorization", `Bearer ${current.customerToken}`)
        .send({
          pickupStopId,
          deliveryStopId,
          cargoCategoryCode: "FURNITURE",
          description: "Test cargo",
          weightKg,
        });

    const firstLeg = await createBooking(origin, intermediate, 7_000);
    const secondLeg = await createBooking(intermediate, destination, 7_000);
    const overlapping = await createBooking(origin, destination, 4_000);

    expect(firstLeg.status).toBe(201);
    expect(secondLeg.status).toBe(201);
    expect(overlapping.status).toBe(409);
    expect(overlapping.body.error.code).toBe("CARGO_CAPACITY_UNAVAILABLE");
  });
});
