import { sql } from "drizzle-orm";
import { getDb, type Db } from "../db/client";

export type RateLimitResult = { ok: true } | { ok: false; retryAfterSeconds: number };

export type RateLimitDeps = { db?: Db; now?: () => Date };

const CLEANUP_INTERVAL_MS = 60_000;
const CLEANUP_BATCH = 100;
const CLEANUP_MAX_BATCHES = 10;
let lastCleanup = Number.NEGATIVE_INFINITY;

/** Test hook: forget when cleanup last ran in this process. */
export function resetRateLimitCleanup(): void {
  lastCleanup = Number.NEGATIVE_INFINITY;
}

/**
 * Deletes expired rows of every limiter (each row carries its own expires_at), in batches of CLEANUP_BATCH,
 * looping while a batch came back full (at most CLEANUP_MAX_BATCHES), and at most once a minute per process.
 */
async function cleanup(db: Db, now: Date): Promise<void> {
  if (now.getTime() - lastCleanup < CLEANUP_INTERVAL_MS) return;
  lastCleanup = now.getTime();
  try {
    for (let i = 0; i < CLEANUP_MAX_BATCHES; i++) {
      const result = await db.execute(sql`
        delete from rate_limit where ctid in (
          select ctid from rate_limit where expires_at <= ${now.toISOString()}::timestamptz limit ${CLEANUP_BATCH}
        )`);
      if ((result.rowCount ?? 0) < CLEANUP_BATCH) break;
    }
  } catch {
    // Housekeeping only; a failed cleanup must never fail a request.
  }
}

/**
 * Counts one hit in Postgres with a single atomic INSERT ... ON CONFLICT DO UPDATE (no read-then-write):
 * the row lock serializes concurrent callers, so exactly `limit` calls per window pass. The same statement
 * rolls the window over and stores the row's expiry; the count is capped at limit + 1.
 */
export async function rateLimit(
  name: string,
  key: string,
  { limit, windowSeconds }: { limit: number; windowSeconds: number },
  deps: RateLimitDeps = {},
): Promise<RateLimitResult> {
  if (!Number.isInteger(limit) || limit < 1)
    throw new RangeError("limit must be a positive integer");
  if (!Number.isInteger(windowSeconds) || windowSeconds < 1) {
    throw new RangeError("windowSeconds must be a positive integer");
  }
  const db = deps.db ?? getDb();
  const now = (deps.now ?? (() => new Date()))();
  const nowIso = now.toISOString();
  const expired = sql`rate_limit.expires_at <= ${nowIso}::timestamptz`;
  const result = await db.execute<{ count: number; retry_after: number }>(sql`
    insert into rate_limit (name, key, window_start, count, expires_at)
    values (${name}, ${key}, ${nowIso}::timestamptz, 1, ${nowIso}::timestamptz + make_interval(secs => ${windowSeconds}))
    on conflict (name, key) do update set
      window_start = case when ${expired} then ${nowIso}::timestamptz else rate_limit.window_start end,
      expires_at = case when ${expired}
        then ${nowIso}::timestamptz + make_interval(secs => ${windowSeconds}) else rate_limit.expires_at end,
      count = case when ${expired} then 1 else least(rate_limit.count + 1, ${limit}::int + 1) end
    returning count, ceil(extract(epoch from (expires_at - ${nowIso}::timestamptz)))::int as retry_after
  `);
  await cleanup(db, now);
  const row = result.rows[0];
  if (!row) throw new Error("rate limit upsert returned no row");
  if (row.count <= limit) return { ok: true };
  return { ok: false, retryAfterSeconds: Math.max(1, row.retry_after) };
}
