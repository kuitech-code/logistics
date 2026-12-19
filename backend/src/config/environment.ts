import "dotenv/config";

export const environment = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT ?? 4000),
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgresql://logistics:logistics@localhost:5432/logistics",
  databasePoolMin: Number(process.env.DATABASE_POOL_MIN ?? 2),
  databasePoolMax: Number(process.env.DATABASE_POOL_MAX ?? 10),
} as const;
