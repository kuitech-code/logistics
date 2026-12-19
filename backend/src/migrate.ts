import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { database } from "./config/database.js";

const migrationsDirectory = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "migrations",
);

async function migrate(): Promise<void> {
  await database.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      name text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `);

  const migrationNames = (await fs.readdir(migrationsDirectory))
    .filter((name) => name.endsWith(".sql"))
    .sort();

  for (const name of migrationNames) {
    const applied = await database.query(
      "SELECT 1 FROM schema_migrations WHERE name = $1",
      [name],
    );

    if (applied.rowCount !== 0) {
      continue;
    }

    const sql = await fs.readFile(
      path.join(migrationsDirectory, name),
      "utf8",
    );

    await database.query("BEGIN");
    try {
      await database.query(sql);
      await database.query(
        "INSERT INTO schema_migrations (name) VALUES ($1)",
        [name],
      );
      await database.query("COMMIT");
      console.log(`Applied migration ${name}`);
    } catch (error) {
      await database.query("ROLLBACK");
      throw error;
    }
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
