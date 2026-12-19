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
      await client.query(`DELETE FROM trips WHERE organization_id = $1`, [
        current.organizationId,
      ]);
      await client.query(
        `DELETE FROM driver_assignments
          WHERE vehicle_id IN (SELECT id FROM vehicles WHERE organization_id = $1)`,
        [current.organizationId],
      );
      await client.query(`DELETE FROM drivers WHERE id = $1`, [
        current.driverId,
      ]);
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
    expect(
      response.body.data.some(
        (trip: { id: string }) => trip.id === current.tripId,
      ),
    ).toBe(true);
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
});
