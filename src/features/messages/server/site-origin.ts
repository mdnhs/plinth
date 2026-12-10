import type { MiddlewareHandler } from "hono";
import { apiError, type AppEnv } from "@/server/middleware";

/** The origin (`scheme://host[:port]`) of the site URL, e.g. `NEXT_PUBLIC_SITE_URL` (MSG-021). */
export function siteOrigin(siteUrl: string): string {
  return new URL(siteUrl).origin;
}

/**
 * Public write guard (MSG-021, MSG-092): the request's `Origin` header must equal the site's own origin, else 403
 * `forbidden`. A missing `Origin` is refused too (every browser sends one on a cross-site or same-site POST). No CORS
 * header is ever set, so another origin's preflight gets nothing that allows the request.
 */
export function requireSiteOrigin(siteUrl: () => string): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const origin = c.req.header("origin");
    if (!origin || origin !== siteOrigin(siteUrl())) {
      return apiError(c, 403, "forbidden", "Origin not allowed");
    }
    await next();
  };
}
