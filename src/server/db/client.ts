import { attachDatabasePool } from "@vercel/functions";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { getEnv } from "../env";
import * as schema from "./schema";

export function createDb(connectionString: string) {
  const pool = new Pool({ connectionString, max: 10, connectionTimeoutMillis: 5000 });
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
