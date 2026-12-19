export type SegmentReservation = {
  pickupOrder: number;
  deliveryOrder: number;
  reservedWeightKg: number;
  status: "PENDING" | "CONFIRMED";
  expiresAt: Date | null;
};

export function calculatePeakSegmentLoad(
  pickupOrder: number,
  deliveryOrder: number,
  reservations: readonly SegmentReservation[],
  now: number = Date.now(),
): number {
  let peakLoadKg = 0;

  for (let segment = pickupOrder; segment < deliveryOrder; segment += 1) {
    let segmentLoadKg = 0;

    for (const reservation of reservations) {
      const active =
        reservation.status === "CONFIRMED" ||
        (reservation.status === "PENDING" &&
          reservation.expiresAt !== null &&
          reservation.expiresAt.getTime() > now);
      const overlaps =
        reservation.pickupOrder <= segment &&
        reservation.deliveryOrder > segment;

      if (active && overlaps) {
        segmentLoadKg += reservation.reservedWeightKg;
      }
    }

    peakLoadKg = Math.max(peakLoadKg, segmentLoadKg);
  }

  return peakLoadKg;
}
