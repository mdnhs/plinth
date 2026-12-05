import { Hono } from "hono";
import { apiError, type AppEnv } from "@/server/middleware";
import { assertTrustedOrigins, type Auth } from "../server/auth";

/**
 * Better Auth under `/api/auth/*` (AUTH-001), mounted at `/auth` inside the `/api` app. A 429 from Better Auth's
 * limiter (or its two-factor lockout) is re-shaped into the API's `rate_limited` error with `Retry-After`. Every
 * other response keeps Better Auth's own body (its client parses `{ code, message }`; the documented PLT-002
 * exception) but gets the request id header like every API response.
 */
/**
 * The Better Auth endpoints reachable over HTTP (AUTH-049). Everything else (enable/disable two-factor, backup
 * code generation, sign-up, change-password, ...) answers 404: factor management goes through the owner routes
 * under `/api/admin/security`, which add the password re-entry, session revocation and rate limits.
 */
export const PUBLIC_AUTH_PATHS: Readonly<Record<string, "GET" | "POST">> = {
  "/sign-in/email": "POST",
  "/sign-out": "POST",
  "/get-session": "GET",
  "/two-factor/verify-totp": "POST",
  "/two-factor/verify-backup-code": "POST",
  "/two-factor/passkey/options": "POST",
  "/two-factor/verify-passkey": "POST",
};

export function authRoutes(resolveAuth: () => Auth) {
  return new Hono<AppEnv>().on(["GET", "POST"], "/*", async (c) => {
    const subPath = c.req.path.replace(/^\/api\/auth/, "").replace(/\/+$/, "");
    if (PUBLIC_AUTH_PATHS[subPath] !== c.req.method) {
      return apiError(c, 404, "not_found", "Not found");
    }
    const auth = resolveAuth();
    await assertTrustedOrigins(auth);
    const res = await auth.handler(c.req.raw);
    if (res.status !== 429) {
      // Better Auth builds its own Response, so the header the requestId middleware prepared is not on it.
      const headers = new Headers(res.headers);
      headers.set("x-request-id", c.get("requestId"));
      return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
    }
    const retryAfter = res.headers.get("x-retry-after");
    if (retryAfter) c.header("retry-after", retryAfter);
    return apiError(c, 429, "rate_limited", "Too many requests");
  });
}
