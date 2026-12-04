import { NextResponse, type NextRequest } from "next/server";
import {
  ADMIN_PATH_HEADER,
  adminRedirect,
  resolveAdminSession,
} from "@/features/admin-shell";
import { isProduction } from "@/server/env";

/**
 * 1. Dev-only routes (/dev/..., the component gallery) answer a real 404 in production. The gallery page
 *    also calls notFound(), but the (dev) root layout is request-bound and streams, so a notFound() thrown in
 *    the page arrives after the 200 status is committed; only the proxy runs before rendering.
 * 2. Admin routes (/admin, /admin/...): because the (admin) root layout streams with cacheComponents enabled,
 *    a redirect() inside a layout/page would stream after HTTP 200. Resolving the session here enforces a
 *    real HTTP 307 before any HTML is sent (ADM-004..006), while layouts and page loaders still guard with
 *    requireAdminPage / requireSignInPage as defense in depth (ADM-008). Also forwards `x-plinth-admin-path`.
 * The matcher covers only /dev and /admin: public routes never pass through the proxy and stay cacheable (SET-010).
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname === "/dev" || pathname.startsWith("/dev/")) {
    if (isProduction) return NextResponse.rewrite(new URL("/_dev-route-disabled", request.url));
    return NextResponse.next();
  }
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const session = await resolveAdminSession(request.headers);
    const destination = adminRedirect(pathname, search, session);
    if (destination) {
      return NextResponse.redirect(new URL(destination, request.url), 307);
    }
    const headers = new Headers(request.headers);
    headers.set(ADMIN_PATH_HEADER, `${pathname}${search}`);
    return NextResponse.next({ request: { headers } });
  }
  return NextResponse.next();
}

export const config = { matcher: ["/dev", "/dev/:path*", "/admin", "/admin/:path*"] };
