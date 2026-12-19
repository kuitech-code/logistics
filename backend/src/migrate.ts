import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { database } from "./config/database.js";

const migrationsDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "migrations",
);

async function migrate(): Promise<void> {
  const client = await database.connect();
  try {
    await client.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

    const migrationNames = (await fs.readdir(migrationsDirectory))
      .filter((name) => name.endsWith(".sql"))
      .sort();

    for (const name of migrationNames) {
      await client.query("BEGIN");
      try {
        await client.query(
          "SELECT pg_advisory_xact_lock(hashtext('logistics-schema-migrations'))",
        );
        const applied = await client.query(
          "SELECT 1 FROM schema_migrations WHERE name = $1",
          [name],
        );

        if (applied.rowCount !== 0) {
          await client.query("COMMIT");
          continue;
        }

        const sql = await fs.readFile(
          path.join(migrationsDirectory, name),
          "utf8",
        );

        await client.query(sql);
        await client.query("INSERT INTO schema_migrations (name) VALUES ($1)", [
          name,
        ]);
        await client.query("COMMIT");
        console.log(`Applied migration ${name}`);
      } catch (error) {
        await client.query("ROLLBACK");
        throw error;
      }
    }
  } finally {
    client.release();
  }
}

migrate()
  .catch((error: unknown) => {
    console.error("Database migration failed", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await database.end();
  });
