import { sql } from "drizzle-orm";
import { getDb, type Db } from "../db/client";

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export type RateLimitDeps = { db?: Db; now?: () => Date };

const CLEANUP_INTERVAL_MS = 60_000;
const CLEANUP_BATCH = 100;
let lastCleanup = Number.NEGATIVE_INFINITY;

/** Test hook: forget when cleanup last ran in this process. */
export function resetRateLimitCleanup(): void {
  lastCleanup = Number.NEGATIVE_INFINITY;
}

/** Deletes at most CLEANUP_BATCH expired rows of one limiter, at most once a minute per process. */
async function cleanup(db: Db, name: string, windowSeconds: number, now: Date): Promise<void> {
  if (now.getTime() - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now.getTime();
  try {
    await db.execute(sql`
      delete from rate_limit where ctid in (
        select ctid from rate_limit
        where name = ${name} and window_start + make_interval(secs => ${windowSeconds}) <= ${now.toISOString()}::timestamptz
        limit ${CLEANUP_BATCH}
      )`);
  } catch {
    // Housekeeping only; a failed cleanup must never fail a request.
  }
}

/**
 * Counts one hit in Postgres with a single atomic INSERT ... ON CONFLICT DO UPDATE (no read-then-write):
 * the row lock serializes concurrent callers, so exactly `limit` calls per window pass.
 */
export async function rateLimit(
  name: string,
  key: string,
  { limit, windowSeconds }: { limit: number; windowSeconds: number },
  deps: RateLimitDeps = {},
): Promise<RateLimitResult> {
  const db = deps.db ?? getDb();
  const now = (deps.now ?? (() => new Date()))();
  const nowIso = now.toISOString();
  const result = await db.execute<{ count: number; retry_after: number }>(sql`
    insert into rate_limit (name, key, window_start, count)
    values (${name}, ${key}, ${nowIso}::timestamptz, 1)
    on conflict (name, key) do update set
      window_start = case
        when rate_limit.window_start + make_interval(secs => ${windowSeconds}) <= ${nowIso}::timestamptz
        then ${nowIso}::timestamptz else rate_limit.window_start end,
      count = case
        when rate_limit.window_start + make_interval(secs => ${windowSeconds}) <= ${nowIso}::timestamptz
        then 1 else rate_limit.count + 1 end
    returning count,
      ceil(extract(epoch from (window_start + make_interval(secs => ${windowSeconds}) - ${nowIso}::timestamptz)))::int as retry_after
  `);
  await cleanup(db, name, windowSeconds, now);
  const row = result.rows[0];
  if (!row) throw new Error("rate limit upsert returned no row");
  if (row.count <= limit) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.max(1, row.retry_after) };
}
