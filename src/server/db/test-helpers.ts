import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

/** Marker table, created only by `markTestDatabase` (run by `pnpm db:migrate:test`); never by a migration. */
const MARKER_TABLE = "_plinth_env";

/** Host (Neon `-pooler` suffix removed, so pooled and direct strings of one endpoint match) plus database name. */
function endpointOf(url: string): { host: string; database: string } {
  const parsed = new URL(url);
  const host = parsed.hostname.toLowerCase().replace(/^([^.]+)-pooler(?=\.)/, "$1");
  return { host, database: parsed.pathname.replace(/^\//, "") };
}

type GuardInput = {
  nodeEnv: string | undefined;
  testUrl: string | undefined;
  /** DATABASE_URL and DATABASE_URL_UNPOOLED as loaded from the environment. */
  productionUrls: ReadonlyArray<string | undefined>;
};

/**
 * Pure guard (unit-tested on injected URLs). Fails closed: throws unless NODE_ENV is "test", a test URL
 * exists, at least one production URL is known, and the test URL's endpoint differs from every one of them.
 */
export function assertSafeResetTarget({ nodeEnv, testUrl, productionUrls }: GuardInput): void {
  if (nodeEnv !== "test") throw new Error("resetTestDb only runs when NODE_ENV is 'test'");
  if (!testUrl) throw new Error("resetTestDb needs TEST_DATABASE_URL (see .env.test.example)");
  const known = productionUrls.filter((url): url is string => Boolean(url));
  if (known.length === 0) {
    throw new Error(
      "resetTestDb refused: neither DATABASE_URL nor DATABASE_URL_UNPOOLED is set, so it cannot prove the target is not production (load .env.local too)",
    );
  }
  const target = endpointOf(testUrl);
  for (const url of known) {
    if (endpointOf(url).host === target.host) {
      throw new Error("resetTestDb refused: TEST_DATABASE_URL points at the production database");
    }
  }
}

/** Marks the database behind `url` as the test branch. Run by `pnpm db:migrate:test`, never against production. */
export async function markTestDatabase(url: string): Promise<void> {
  const pool = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await pool.query(`create table if not exists ${MARKER_TABLE} (kind text primary key)`);
    await pool.query(`insert into ${MARKER_TABLE} (kind) values ('test') on conflict do nothing`);
  } finally {
    await pool.end();
  }
}

/**
 * Empties every app table of the dedicated Neon `test` branch (TEST_DATABASE_URL). It only truncates when
 * (1) NODE_ENV is "test", (2) the test URL's endpoint differs from DATABASE_URL and DATABASE_URL_UNPOOLED
 * (pooled and direct forms compared alike; fails closed when neither is set), and (3) the connected database
 * holds the `_plinth_env` row with kind 'test', which only `pnpm db:migrate:test` writes.
 */
export async function resetTestDb(): Promise<void> {
  const testUrl = process.env.TEST_DATABASE_URL;
  assertSafeResetTarget({
    nodeEnv: process.env.NODE_ENV,
    testUrl,
    productionUrls: [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED],
  });
  const tables = (Object.values(schema) as unknown[])
    .filter((value) => is(value, PgTable))
    .map((table) => `"${getTableName(table as PgTable)}"`);
  if (tables.length === 0) return;
  const pool = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    let marked = false;
    try {
      const result = await pool.query(`select 1 from ${MARKER_TABLE} where kind = 'test'`);
      marked = result.rowCount === 1;
    } catch {
      marked = false;
    }
    if (!marked) {
      throw new Error(
        "resetTestDb refused: the database has no test marker (run `pnpm db:migrate:test` against the test branch)",
      );
    }
    await pool.query(`truncate table ${tables.join(", ")} restart identity cascade`);
  } finally {
    await pool.end();
  }
}
