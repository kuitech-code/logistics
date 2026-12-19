import { describe, expect, it } from "vitest";

import { createVehicleSchema } from "./transporter.routes.js";

describe("vehicle registration validation", () => {
  it("normalizes registration numbers and accepts valid capacity", () => {
    const result = createVehicleSchema.safeParse({
      registrationNumber: " kca 123a ",
      vehicleType: "Lorry",
      maxLoadKg: 8_000,
      maxVolumeM3: 32,
    });

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.registrationNumber).toBe("KCA 123A");
    }
  });

  it("rejects non-positive and implausibly high load capacities", () => {
    for (const maxLoadKg of [0, -1, 100_001]) {
      expect(
        createVehicleSchema.safeParse({
          registrationNumber: "KCA123A",
          vehicleType: "Lorry",
          maxLoadKg,
        }).success,
      ).toBe(false);
    }
  });
});
