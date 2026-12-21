import dotenv from "dotenv";
import { fileURLToPath } from "node:url";

dotenv.config({
  path: fileURLToPath(new URL("../../../.env", import.meta.url)),
});

const jwtAccessSecret =
  process.env.JWT_ACCESS_SECRET ??
  (process.env.NODE_ENV === "production"
    ? undefined
    : "development-only-access-secret-change-before-production");

const jwtRefreshSecret =
  process.env.JWT_REFRESH_SECRET ??
  (process.env.NODE_ENV === "production"
    ? undefined
    : "development-only-refresh-secret-change-before-production");
const capacityReservationTtlSeconds = Number(
  process.env.CAPACITY_RESERVATION_TTL_SECONDS ?? 900,
);

if (!jwtAccessSecret || !jwtRefreshSecret) {
  throw new Error(
    "JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in production",
  );
}
if (
  !Number.isSafeInteger(capacityReservationTtlSeconds) ||
  capacityReservationTtlSeconds <= 0
) {
  throw new Error(
    "CAPACITY_RESERVATION_TTL_SECONDS must be a positive integer",
  );
}

export const environment = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgresql://logistics:logistics@localhost:5432/logistics",
  databasePoolMin: Number(process.env.DATABASE_POOL_MIN ?? 2),
  databasePoolMax: Number(process.env.DATABASE_POOL_MAX ?? 10),
  allowedOrigins: (process.env.ALLOWED_ORIGINS ?? "http://localhost:5173")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
  jwtAccessSecret,
  jwtRefreshSecret,
  accessTokenLifetimeSeconds: Number(
    process.env.ACCESS_TOKEN_LIFETIME_SECONDS ?? 900,
  ),
  refreshTokenLifetimeSeconds: Number(
    process.env.REFRESH_TOKEN_LIFETIME_SECONDS ?? 2592000,
  ),
  capacityReservationTtlSeconds,
} as const;
