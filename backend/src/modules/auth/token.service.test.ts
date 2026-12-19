import { describe, expect, it } from "vitest";

import { createOpaqueToken, hashToken, verifyAccessToken } from "./token.service.js";

describe("authentication token service", () => {
  it("creates opaque refresh tokens and stable hashes", () => {
    const token = createOpaqueToken();

    expect(token).toHaveLength(43);
    expect(hashToken(token)).toBe(hashToken(token));
    expect(hashToken(token)).not.toBe(token);
  });

  it("rejects an access token with the wrong token type", () => {
    expect(() =>
      verifyAccessToken("not-a-valid-access-token"),
    ).toThrow();
  });
});
