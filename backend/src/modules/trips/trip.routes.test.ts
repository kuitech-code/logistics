import { describe, expect, it } from "vitest";

import { createTripSchema, tripSearchSchema } from "./trip.routes.js";

const validTrip = {
  vehicleId: "c1b6c475-bd98-40cc-9dad-4d8c1ad4ff81",
  departureAt: "2027-01-02T08:00:00+03:00",
  estimatedArrivalAt: "2027-01-02T15:00:00+03:00",
  bookingDeadlineAt: "2027-01-01T20:00:00+03:00",
  availableCapacityKg: 8_000,
  stops: [
    {
      name: "Nyahururu",
      location: { latitude: 0.035, longitude: 36.36 },
    },
    {
      name: "Nakuru",
      arrivalAt: "2027-01-02T10:00:00+03:00",
      departureAt: "2027-01-02T10:15:00+03:00",
    },
    { name: "Nairobi" },
  ],
};

describe("trip creation validation", () => {
  it("accepts a future multi-stop route with increasing times", () => {
    expect(createTripSchema.safeParse(validTrip).success).toBe(true);
  });

  it("rejects a route whose arrival is not after its departure", () => {
    const invalidTrip = {
      ...validTrip,
      estimatedArrivalAt: validTrip.departureAt,
    };

    expect(createTripSchema.safeParse(invalidTrip).success).toBe(false);
  });

  it("rejects out-of-order stop times and coordinates outside valid ranges", () => {
    const invalidTrip = {
      ...validTrip,
      stops: [
        validTrip.stops[0],
        {
          ...validTrip.stops[1],
          arrivalAt: "2027-01-02T07:00:00+03:00",
          location: { latitude: 91, longitude: 36.5 },
        },
        validTrip.stops[2],
      ],
    };

    expect(createTripSchema.safeParse(invalidTrip).success).toBe(false);
  });
});

describe("trip search validation", () => {
  it("accepts route, departure window, and minimum offered capacity filters", () => {
    expect(
      tripSearchSchema.safeParse({
        origin: "Nairobi",
        departureFrom: "2027-01-02T00:00:00+03:00",
        departureTo: "2027-01-02T23:59:59+03:00",
        minCapacityKg: "2500",
      }).success,
    ).toBe(true);
  });

  it("rejects invalid date order and non-positive capacity filters", () => {
    expect(
      tripSearchSchema.safeParse({
        departureFrom: "2027-01-03T00:00:00+03:00",
        departureTo: "2027-01-02T23:59:59+03:00",
        minCapacityKg: "0",
      }).success,
    ).toBe(false);
  });
});
