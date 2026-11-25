import { Hono } from "hono";
import { apiError, type AppEnv } from "@/server/middleware";
import { assertTrustedOrigins, type Auth } from "../server/auth";

/**
 * Better Auth under `/api/auth/*` (AUTH-001), mounted at `/auth` inside the `/api` app. A 429 from Better Auth's
 * limiter (or its two-factor lockout) is re-shaped into the API's `rate_limited` error with `Retry-After`.
 */
export function authRoutes(resolveAuth: () => Auth) {
  return new Hono<AppEnv>().on(["GET", "POST"], "/*", async (c) => {
    const auth = resolveAuth();
    await assertTrustedOrigins(auth);
    const res = await auth.handler(c.req.raw);
    if (res.status !== 429) return res;
    const retryAfter = res.headers.get("x-retry-after");
    if (retryAfter) c.header("retry-after", retryAfter);
    return apiError(c, 429, "rate_limited", "Too many requests");
  });
}
