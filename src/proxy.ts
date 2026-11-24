import { NextResponse, type NextRequest } from "next/server";
import { isProduction } from "@/server/env";

/**
 * Dev-only routes (/dev/..., the component gallery) answer a real 404 in production. The gallery page
 * also calls notFound(), but the root layout is request-bound and streams, so a notFound() thrown in
 * the page arrives after the 200 status is committed; only the proxy runs before rendering.
 */
export function proxy(request: NextRequest) {
  if (isProduction) return NextResponse.rewrite(new URL("/_dev-route-disabled", request.url));
  return NextResponse.next();
}

export const config = { matcher: ["/dev", "/dev/:path*"] };
