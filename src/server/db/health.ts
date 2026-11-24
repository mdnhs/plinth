import { Pool } from "pg";
import { getEnv } from "../env";

const TIMEOUT_MS = 3000;

/** True when `select 1` succeeds within 3 seconds. Never throws. */
export async function checkDb(connectionString?: string): Promise<boolean> {
  let pool: Pool | undefined;
  try {
    pool = new Pool({
      connectionString: connectionString ?? getEnv().DATABASE_URL,
      max: 1,
      connectionTimeoutMillis: TIMEOUT_MS,
      query_timeout: TIMEOUT_MS,
    });
    pool.on("error", () => {});
    await pool.query("select 1");
    return true;
  } catch {
    return false;
  } finally {
    await pool?.end().catch(() => {});
  }
}
