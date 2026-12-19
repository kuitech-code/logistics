import { describe, expect, it } from "vitest";

import {
  calculatePeakSegmentLoad,
  type SegmentReservation,
} from "./capacity.service.js";

const now = Date.parse("2026-01-01T00:00:00.000Z");

function reservation(
  pickupOrder: number,
  deliveryOrder: number,
  reservedWeightKg: number,
  options: Partial<SegmentReservation> = {},
): SegmentReservation {
  return {
    pickupOrder,
    deliveryOrder,
    reservedWeightKg,
    status: "CONFIRMED",
    expiresAt: null,
    ...options,
  };
}

describe("segment-based trip capacity", () => {
  it("allows bookings on separate route segments to use capacity independently", () => {
    const reservations = [reservation(1, 2, 7_000), reservation(2, 3, 7_000)];

    expect(calculatePeakSegmentLoad(1, 3, reservations, now)).toBe(7_000);
  });

  it("counts cargo together only where their route segments overlap", () => {
    const reservations = [
      reservation(1, 3, 4_000),
      reservation(2, 4, 3_000),
      reservation(3, 4, 2_000),
    ];

    expect(calculatePeakSegmentLoad(1, 4, reservations, now)).toBe(7_000);
    expect(calculatePeakSegmentLoad(3, 4, reservations, now)).toBe(5_000);
  });

  it("ignores expired pending reservations but retains confirmed reservations", () => {
    const reservations = [
      reservation(1, 3, 8_000, {
        status: "PENDING",
        expiresAt: new Date(now),
      }),
      reservation(1, 3, 2_000),
    ];

    expect(calculatePeakSegmentLoad(1, 3, reservations, now)).toBe(2_000);
  });
});
