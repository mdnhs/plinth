import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_PATH_HEADER, adminRedirect, resolveAdminSession } from "@/features/admin-shell";
import { isProduction } from "@/server/env";

// One segment under /experience, except the list page's own Open Graph image route.
const EXPERIENCE_DETAIL = /^\/experience\/(?!opengraph-image-[a-z0-9]+$)([^/]+)$/;

/**
 * 1. Dev-only routes (/dev/..., the component gallery) answer a real 404 in production. The gallery page
 *    also calls notFound(), but the (dev) root layout is request-bound and streams, so a notFound() thrown in
 *    the page arrives after the 200 status is committed; only the proxy runs before rendering.
 * 2. Admin routes (/admin, /admin/...): because the (admin) root layout streams with cacheComponents enabled,
 *    a redirect() inside a layout/page would stream after HTTP 200. Resolving the session here enforces a
 *    real HTTP 307 before any HTML is sent (ADM-004..006), while layouts and page loaders still guard with
 *    requireAdminPage / requireSignInPage as defense in depth (ADM-008). Also forwards `x-plinth-admin-path`.
 * 3. Experience detail pages (/experience/<slug>, EXP-007, EXP-069): a slug published after the build renders on
 *    demand behind the prerendered fallback shell, so a notFound() or redirect() in the page would also stream after
 *    HTTP 200. The proxy answers from the cached read (tag `experience`) first: an old slug gets a real 308 with
 *    `Cache-Control: no-store` (a later publish may take the slug back), an unknown, unpublished or details-off slug
 *    a real 404; a live role continues to the page.
 *    `/experience` itself answers 404 the same way when no published role is shown (OD-110).
 * The matcher covers only /dev, /admin and the experience URLs; the pages keep their cached HTML (SET-010).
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
  if (pathname === "/experience") {
    // OD-110: no published role on the homepage list means 404, decided before the cached page is served (a
    // notFound() rendered into the page cache would not follow the next publish).
    const api = await fetch(new URL("/api/experience", request.url));
    const list = api.ok ? ((await api.json()) as { items?: { showOnHomepage?: boolean }[] }) : null;
    if (!list?.items?.some((role) => role.showOnHomepage)) {
      return NextResponse.rewrite(new URL("/_experience-not-found", request.url));
    }
    return NextResponse.next();
  }
  const detail = EXPERIENCE_DETAIL.exec(pathname);
  if (detail) {
    let slug: string;
    try {
      slug = decodeURIComponent(detail[1]!);
    } catch {
      return NextResponse.rewrite(new URL("/_experience-not-found", request.url));
    }
    const api = await fetch(new URL(`/api/experience/${encodeURIComponent(slug)}`, request.url), {
      redirect: "manual",
    });
    if (api.status === 308) {
      // The API points at its own URL of the current slug: map it to the page.
      const current = (api.headers.get("location") ?? "").split("/").pop() ?? "";
      const res = NextResponse.redirect(
        new URL(`/experience/${current}${search}`, request.url),
        308,
      );
      res.headers.set("Cache-Control", "no-store");
      return res;
    }
    const role = api.ok ? ((await api.json()) as { showDetailsLink?: boolean }) : null;
    if (!role?.showDetailsLink) {
      // No such route: Next answers its not-found page with a real 404.
      return NextResponse.rewrite(new URL("/_experience-not-found", request.url));
    }
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/dev", "/dev/:path*", "/admin", "/admin/:path*", "/experience", "/experience/:slug"],
};
