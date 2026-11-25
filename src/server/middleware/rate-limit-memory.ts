import type { Context, MiddlewareHandler } from "hono";
import { apiError } from "./error-handler";
import type { AppEnv } from "./types";

/**
 * Client key: first address of `x-forwarded-for`, then `x-real-ip`, then "unknown". The first value
 * is trusted only because the platform (Vercel) overwrites the header with the real client address;
 * behind a proxy that appends instead, a client could pick its own key.
 */
export function clientKey(c: Context): string {
  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return c.req.header("x-real-ip")?.trim() || "unknown";
}

type Options = {
  limit?: number;
  windowSeconds?: number;
  exempt?: string[];
  /** Hard cap on tracked keys; beyond it new keys share one overflow bucket (fail closed). */
  maxKeys?: number;
  /** Injectable clock for tests. */
  now?: () => number;
};

const OVERFLOW_KEY = "\0overflow";
const normalize = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);

/** Coarse per-instance in-memory limiter for `/api/*`; the precise limits live in Postgres. */
export function memoryRateLimit({
  limit = 120,
  windowSeconds = 60,
  exempt = [],
  maxKeys = 10_000,
  now = Date.now,
}: Options = {}): MiddlewareHandler<AppEnv> {
  const windows = new Map<string, { count: number; resetAt: number }>();
  const exemptPaths = new Set(exempt.map(normalize));
  let lastSweep = 0;

  const sweep = (t: number) => {
    for (const [k, v] of windows) if (v.resetAt <= t) windows.delete(k);
    lastSweep = t;
  };

  return async (c, next) => {
    if (exemptPaths.has(normalize(c.req.path))) return next();
    const t = now();
    // At most one O(n) sweep per window, plus a forced one when the map is full.
    if (t - lastSweep >= windowSeconds * 1000) sweep(t);
    let key = clientKey(c);
    let entry = windows.get(key);
    if (!entry || entry.resetAt <= t) {
      if (!entry && windows.size >= maxKeys) {
        sweep(t);
        if (windows.size >= maxKeys) {
          key = OVERFLOW_KEY;
          entry = windows.get(key);
        }
      }
      if (!entry || entry.resetAt <= t) {
        entry = { count: 0, resetAt: t + windowSeconds * 1000 };
        windows.set(key, entry);
      }
    }
    entry.count += 1;
    if (entry.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - t) / 1000));
      c.header("retry-after", String(retryAfter));
      return apiError(c, 429, "rate_limited", "Too many requests");
    }
    return next();
  };
}
