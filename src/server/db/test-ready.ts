import { Pool } from "pg";

/**
 * Why the prepared test branch cannot be used, or undefined when it can. Integration suites never migrate or
 * mark a database (see docs/testing.md); they only probe for the marker and the base tables.
 */
export async function testDbNotReadyReason(url: string | undefined): Promise<string | undefined> {
  if (!url) return "TEST_DATABASE_URL is missing from .env.test";
  const probe = new Pool({ connectionString: url, max: 1, connectionTimeoutMillis: 5000 });
  try {
    const marker = await probe.query("select 1 from _plinth_env where kind = 'test'");
    if (marker.rowCount !== 1) return "the database has no test marker";
    await probe.query("select 1 from secret limit 1");
    await probe.query("select 1 from rate_limit limit 1");
    return undefined;
  } catch {
    return "the database is unreachable, unmarked or not migrated";
  } finally {
    await probe.end().catch(() => {});
  }
}
