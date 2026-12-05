import type { MiddlewareHandler } from "hono";
import { apiError, type AppEnv } from "@/server/middleware";
import { assertTrustedOrigins, getAuth, type Auth } from "./auth";
import { resolveOwnerSession } from "./owner-session";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const guards = new WeakSet<object>();

/** True for a handler made by requireOwner (used by the admin route-table check). */
export function isOwnerGuard(handler: unknown): boolean {
  return typeof handler === "function" && guards.has(handler);
}

/**
 * Admin guard (AUTH-007, AUTH-009, AUTH-044). No valid owner session gives 401 `unauthorized`; while the account
 * has a second factor (TOTP or passkey) a session counts only when it passed one, and with no factor a
 * password-only session counts (owner decision OD-127). Mutating requests must also carry an `Origin` that Better Auth trusts, else
 * 403 `forbidden` (Better Auth's own CSRF check covers only `/api/auth/*`). On success `c.get("owner")` is set,
 * and a session refresh (updateAge) is passed on to the client as Set-Cookie.
 */
export function requireOwner(resolveAuth: () => Auth = getAuth): MiddlewareHandler<AppEnv> {
  const guard: MiddlewareHandler<AppEnv> = async (c, next) => {
    const auth = resolveAuth();
    await assertTrustedOrigins(auth);
    const resolved = await resolveOwnerSession(auth, c.req.raw.headers);
    if (!resolved) {
      return apiError(c, 401, "unauthorized", "Sign in required");
    }
    if (!SAFE_METHODS.has(c.req.method)) {
      const origin = c.req.header("origin");
      const context = await auth.$context;
      if (!origin || !context.isTrustedOrigin(origin)) {
        return apiError(c, 403, "forbidden", "Origin not allowed");
      }
    }
    c.set("owner", resolved.owner);
    c.set("ownerSessionId", resolved.sessionId);
    await next();
    for (const cookie of resolved.headers.getSetCookie())
      c.res.headers.append("set-cookie", cookie);
  };
  guards.add(guard);
  return guard;
}
