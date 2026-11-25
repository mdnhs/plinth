// Shared, dependency-light guard used by the test helpers (TypeScript) and scripts/db-test.mjs (plain Node).
import pg from "pg";

/** Marker table: written only by `markTestDatabase` (run by `pnpm db:migrate:test`); no migration creates it. */
export const MARKER_TABLE = "_plinth_env";

/** Host (Neon `-pooler` suffix removed, so pooled and direct strings of one endpoint match). */
export function endpointHost(url) {
  return new URL(url).hostname.toLowerCase().replace(/^([^.]+)-pooler(?=\.)/, "$1");
}

/**
 * Fails closed: throws unless a test URL exists, at least one production URL is known, and the test URL's
 * endpoint differs from every known production URL.
 */
export function assertNotProduction({ testUrl, productionUrls }) {
  if (!testUrl) throw new Error("TEST_DATABASE_URL is required (see .env.test.example)");
  const known = productionUrls.filter(Boolean);
  if (known.length === 0) {
    throw new Error(
      "refused: neither DATABASE_URL nor DATABASE_URL_UNPOOLED is known, so it cannot prove the target is not production (provide .env.local)",
    );
  }
  const host = endpointHost(testUrl);
  if (known.some((url) => endpointHost(url) === host)) {
    throw new Error("refused: TEST_DATABASE_URL points at the production database");
  }
}

/** Marks the database behind `testUrl` as the test branch. Guarded: never writes to a production endpoint. */
export async function markTestDatabase(testUrl, productionUrls) {
  assertNotProduction({ testUrl, productionUrls });
  const pool = new pg.Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await pool.query(`create table if not exists ${MARKER_TABLE} (kind text primary key)`);
    await pool.query(`insert into ${MARKER_TABLE} (kind) values ('test') on conflict do nothing`);
  } finally {
    await pool.end();
  }
}
