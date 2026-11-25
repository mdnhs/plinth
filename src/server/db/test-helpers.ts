import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

function host(url: string): string {
  return new URL(url).host;
}

/**
 * Empties every app table of the dedicated Neon `test` branch (TEST_DATABASE_URL).
 * Refuses unless NODE_ENV is "test", and refuses when TEST_DATABASE_URL points at the same host
 * as DATABASE_URL (the production or preview branch), so production can never be truncated.
 */
export async function resetTestDb(): Promise<void> {
  if (process.env.NODE_ENV !== "test") {
    throw new Error("resetTestDb only runs when NODE_ENV is 'test'");
  }
  const testUrl = process.env.TEST_DATABASE_URL;
  if (!testUrl) throw new Error("resetTestDb needs TEST_DATABASE_URL (see .env.test.example)");
  const appUrl = process.env.DATABASE_URL;
  if (appUrl && host(appUrl) === host(testUrl)) {
    throw new Error("resetTestDb refused: TEST_DATABASE_URL has the same host as DATABASE_URL");
  }
  const tables = (Object.values(schema) as unknown[])
    .filter((value) => is(value, PgTable))
    .map((table) => `"${getTableName(table as PgTable)}"`);
  if (tables.length === 0) return;
  const pool = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await pool.query(`truncate table ${tables.join(", ")} restart identity cascade`);
  } finally {
    await pool.end();
  }
}
