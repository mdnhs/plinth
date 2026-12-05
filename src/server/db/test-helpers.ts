import { getTableName, is } from "drizzle-orm";
import { PgTable } from "drizzle-orm/pg-core";
import { Pool } from "pg";
import * as schema from "./schema";

import { assertNotProduction, MARKER_TABLE } from "./safe-target.mjs";

type GuardInput = {
  nodeEnv: string | undefined;
  testUrl: string | undefined;
  /** DATABASE_URL and DATABASE_URL_UNPOOLED as loaded from the environment. */
  productionUrls: ReadonlyArray<string | undefined>;
};

/** Pure guard (unit-tested on injected URLs): NODE_ENV must be "test", then the shared fail-closed check. */
export function assertSafeResetTarget({ nodeEnv, testUrl, productionUrls }: GuardInput): void {
  if (nodeEnv !== "test") throw new Error("resetTestDb only runs when NODE_ENV is 'test'");
  assertNotProduction({ testUrl, productionUrls });
}

/**
 * The URLs the reset target must differ from. Under vitest DATABASE_URL is a blocked address and the real
 * ones are kept under test-only names (vitest.config.mts); the blocked address itself proves nothing.
 */
function productionUrls(): Array<string | undefined> {
  const {
    PLINTH_VITEST_PRODUCTION_URL: kept,
    PLINTH_VITEST_PRODUCTION_URL_UNPOOLED: keptUnpooled,
  } = process.env;
  if (kept !== undefined || keptUnpooled !== undefined) return [kept, keptUnpooled];
  return [process.env.DATABASE_URL, process.env.DATABASE_URL_UNPOOLED];
}

/**
 * Empties every app table of the dedicated Neon `test` branch (TEST_DATABASE_URL). It only truncates when
 * (1) NODE_ENV is "test", (2) the test URL's endpoint differs from DATABASE_URL and DATABASE_URL_UNPOOLED
 * (pooled and direct forms compared alike; fails closed when neither is set), and (3) the connected database
 * holds the `_plinth_env` row with kind 'test', which only `markTestDatabase` writes (via `pnpm db:migrate:test`).
 */
export async function resetTestDb(): Promise<void> {
  const testUrl = process.env.TEST_DATABASE_URL;
  assertSafeResetTarget({
    nodeEnv: process.env.NODE_ENV,
    testUrl,
    productionUrls: productionUrls(),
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
