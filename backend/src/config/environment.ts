import "dotenv/config";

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

if (!jwtAccessSecret || !jwtRefreshSecret) {
  throw new Error(
    "JWT_ACCESS_SECRET and JWT_REFRESH_SECRET must be set in production",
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
} as const;
