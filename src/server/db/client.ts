import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "../env";
import * as schema from "./schema";

const LEGACY_VERIFY_FULL_SSLMODES = new Set(["prefer", "require", "verify-ca"]);

/**
 * Normalizes `sslmode=prefer|require|verify-ca` to `verify-full` unless `uselibpqcompat=true` is set,
 * preserving pg v8's strict verification while silencing the pg-connection-string v9 deprecation warning.
 */
export function normalizePgConnectionString(connectionString: string): string {
  try {
    const url = new URL(connectionString);
    if (url.searchParams.get("uselibpqcompat") === "true") return connectionString;
    const sslmode = url.searchParams.get("sslmode");
    if (sslmode && LEGACY_VERIFY_FULL_SSLMODES.has(sslmode)) {
      url.searchParams.set("sslmode", "verify-full");
      return url.toString();
    }
    return connectionString;
  } catch {
    return connectionString;
  }
}

export function createDb(connectionString: string) {
  const pool = new Pool({
    connectionString: normalizePgConnectionString(connectionString),
    max: 10,
    connectionTimeoutMillis: 5000,
  });
  return { db: drizzle({ client: pool, schema }), pool };
}

export type Db = ReturnType<typeof createDb>["db"];

let instance: Db | undefined;

/**
 * One pooled node-postgres client per process, as Neon recommends on Vercel (Fluid compute):
 * attachDatabasePool lets Vercel close idle connections before the function is suspended.
 * DATABASE_URL must be the pooled (-pooler) connection string.
 */
export function getDb(): Db {
  if (!instance) {
    const { db, pool } = createDb(getEnv().DATABASE_URL);
    attachDatabasePool(pool);
    instance = db;
  }
  return instance;
}
