import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_PATH_HEADER, adminRedirect, resolveAdminSession } from "@/features/admin-shell";
import { blogRouteDecision } from "@/features/blog/proxy";
import { experienceRouteDecision } from "@/features/experience";
import { pageRouteDecision } from "@/features/pages/proxy";
import { contactRouteDecision } from "@/features/messages/proxy";
import { projectRouteDecision } from "@/features/projects/proxy";
import { isProduction } from "@/server/env";

/**
 * 1. Dev-only routes (/dev/..., the component gallery) answer a real 404 in production. The gallery page
 *    also calls notFound(), but the (dev) root layout is request-bound and streams, so a notFound() thrown in
 *    the page arrives after the 200 status is committed; only the proxy runs before rendering.
 * 2. Admin routes (/admin, /admin/...): because the (admin) root layout streams with cacheComponents enabled,
 *    a redirect() inside a layout/page would stream after HTTP 200. Resolving the session here enforces a
 *    real HTTP 307 before any HTML is sent (ADM-004..006), while layouts and page loaders still guard with
 *    requireAdminPage / requireSignInPage as defense in depth (ADM-008). Also forwards `x-plinth-admin-path`.
 * 3. Experience URLs (/experience, /experience/<slug>; EXP-007, EXP-069, OD-110, OD-135): a detail page renders its
 *    role per request inside the prerendered shell, so a notFound() or redirect() there would stream after HTTP 200.
 *    The proxy decides first from a direct database read (`experienceRouteDecision`: no HTTP hop, no CDN-cacheable
 *    response, so a publish is visible on the next request): an old slug gets a real 308 with `Cache-Control:
 *    no-store`, an unknown, draft or details-off slug and a list with no shown role a real 404. If the read fails,
 *    the request goes on to the page (fail open; the page keeps its own backstop).
 * 4. Projects URLs (/projects, /projects/<slug>; PRJ-008, PRJ-069, PRJ-070): the same, from `projectRouteDecision`
 *    (an unknown, draft or case-study-off slug and a list with no shown project are a real 404).
 * 5. About, Privacy and Terms (/about, /privacy, /terms; PGS-072): prerendered pages whose status cannot flip after a
 *    hide, so `pageRouteDecision` answers a real 404 while the page is not public (PGS-008), from a direct read.
 * 6. Blog post URLs (/blog/<slug>; BLG-071): the same, from `blogRouteDecision` with the visibility module's time rule
 *    (an unknown, draft or not-yet-due slug is a real 404; an old slug of a public post a 308). `/blog` itself is not
 *    checked: with no public post it answers 200 with the empty state (BLG-066).
 * 7. The Contact page (/contact, MSG-080, OD-252): the same, from `contactRouteDecision` (switched off or no Let's Talk
 *    content is a real 404; anything below /contact is a 404 without a read).
 * The matcher covers only /dev, /admin, the experience, the projects, the three page URLs, the blog post URLs and the
 * contact URLs; the pages keep their cached HTML (SET-010).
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
  const experience = await experienceRouteDecision(pathname);
  if (experience) return answer(request, experience, "/experience", "/_experience-not-found");
  const projects = await projectRouteDecision(pathname);
  if (projects) return answer(request, projects, "/projects", "/_projects-not-found");
  const page = await pageRouteDecision(pathname);
  if (page) return answer(request, page, "/", "/_pages-not-found");
  const blog = await blogRouteDecision(pathname);
  if (blog) return answer(request, blog, "/blog", "/_blog-not-found");
  const contact = await contactRouteDecision(pathname);
  if (contact) return answer(request, contact, "/contact", "/_contact-not-found");
  return NextResponse.next();
}

type RouteDecision = { kind: "pass" } | { kind: "redirect"; to: string } | { kind: "missing" };

/** A 308 to the current slug (never cached), a real 404, or the page. */
function answer(request: NextRequest, decision: RouteDecision, base: string, notFound: string) {
  if (decision.kind === "redirect") {
    const res = NextResponse.redirect(
      new URL(`${base}/${encodeURIComponent(decision.to)}${request.nextUrl.search}`, request.url),
      308,
    );
    // A later publish may take the old slug back, so the redirect is never cached.
    res.headers.set("Cache-Control", "no-store");
    return res;
  }
  if (decision.kind === "missing") {
    // No such route: Next answers its not-found page with a real 404.
    return NextResponse.rewrite(new URL(notFound, request.url));
  }
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/dev",
    "/dev/:path*",
    "/admin",
    "/admin/:path*",
    "/experience",
    "/experience/:slug",
    "/projects",
    "/projects/:slug",
    "/about",
    "/privacy",
    "/terms",
    "/blog/:slug",
    "/contact",
    "/contact/:path*",
  ],
};
