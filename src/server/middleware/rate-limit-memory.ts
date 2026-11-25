import type { Context, MiddlewareHandler } from "hono";
import { apiError } from "./error-handler";
import type { AppEnv } from "./types";

/**
 * Client key: first address of `x-forwarded-for` (set by the platform, Vercel), then `x-real-ip`,
 * then "unknown". The platform appends the real client address, so a client-supplied header cannot
 * start a fresh window for a key the platform already sees.
 */
export function clientKey(c: Context): string {
  const forwarded = c.req.header("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return c.req.header("x-real-ip")?.trim() || "unknown";
}

type Options = { limit?: number; windowSeconds?: number; exempt?: string[] };

/** Coarse per-instance in-memory limiter for `/api/*`; the precise limits live in Postgres. */
export function memoryRateLimit({
  limit = 120,
  windowSeconds = 60,
  exempt = [],
}: Options = {}): MiddlewareHandler<AppEnv> {
  const windows = new Map<string, { count: number; resetAt: number }>();
  return async (c, next) => {
    if (exempt.includes(c.req.path)) return next();
    const now = Date.now();
    const key = clientKey(c);
    let entry = windows.get(key);
    if (!entry || entry.resetAt <= now) {
      // Drop expired windows so the map stays bounded by active clients.
      for (const [k, v] of windows) if (v.resetAt <= now) windows.delete(k);
      entry = { count: 0, resetAt: now + windowSeconds * 1000 };
      windows.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > limit) {
      const retryAfter = Math.max(1, Math.ceil((entry.resetAt - now) / 1000));
      c.header("retry-after", String(retryAfter));
      return apiError(c, 429, "rate_limited", "Too many requests");
    }
    return next();
  };
}
