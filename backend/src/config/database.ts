import pg from "pg";

import { environment } from "./environment.js";

const { Pool } = pg;

export const database = new Pool({
  connectionString: environment.databaseUrl,
  max: environment.databasePoolMax,
});
