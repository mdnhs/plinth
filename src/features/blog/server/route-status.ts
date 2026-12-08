import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/server/db/client";
import {
  ROUTE_STATUS_DEADLINE_MS,
  ROUTE_STATUS_STATEMENT_TIMEOUT_MS,
  withDeadline,
  withStatementTimeout,
} from "@/server/db/route-status";
import { blogPost, blogPostSlugRedirect } from "@/server/db/schema";
import { systemClock } from "../lib/clock";
import { isPublic, type VisibilityFields } from "../lib/visibility";
import { postSlugSchema } from "../schemas/post";

export type BlogRouteDecision =
  { kind: "pass" } | { kind: "redirect"; to: string } | { kind: "missing" };

// One segment under /blog, except the list page's own Open Graph image route (`opengraph-image-<hash>`).
const POST = /^\/blog\/(?!opengraph-image-[a-z0-9]+$)([^/]+)$/;

/**
 * Which blog URL the proxy checks: a post page `/blog/<slug>`, or none. `/blog` itself is never a 404 (an empty list
 * answers 200 with the empty state, BLG-066), so the proxy leaves it alone.
 */
export function blogRouteTarget(pathname: string): { slug: string } | null | "malformed" {
  const match = POST.exec(pathname);
  if (!match) return null;
  try {
    return { slug: decodeURIComponent(match[1]!) };
  } catch {
    return "malformed";
  }
}

type Moved = VisibilityFields & { slug: string };

/**
 * The decision from the two rows the status read finds (BLG-008, BLG-010, BLG-071), by the visibility module's time
 * rule: the live post at `now` passes; else an old slug of a post public at `now` redirects to its current slug;
 * anything else (unknown, draft, scheduled ahead, an old slug of a hidden post) is missing.
 */
export function routeDecisionOf(
  live: VisibilityFields | null,
  moved: Moved | null,
  slug: string,
  now: Date,
): BlogRouteDecision {
  if (live && isPublic(live, now)) return { kind: "pass" };
  if (moved && moved.slug !== slug && isPublic(moved, now))
    return { kind: "redirect", to: moved.slug };
  return { kind: "missing" };
}

/**
 * The status of `/blog/<slug>` at `now`, read straight from the database (no `"use cache"`, no HTTP hop), each
 * statement under `ROUTE_STATUS_STATEMENT_TIMEOUT_MS`, so a publish, a due schedule or an unpublish shows on the next
 * request.
 */
export async function blogRouteStatus(
  slug: string,
  now: Date,
  db: Db = getDb(),
): Promise<BlogRouteDecision> {
  return withStatementTimeout(db, ROUTE_STATUS_STATEMENT_TIMEOUT_MS, async (tx) => {
    const [live] = await tx
      .select({ status: blogPost.status, scheduledAt: blogPost.scheduledAt })
      .from(blogPost)
      .where(eq(blogPost.slug, slug))
      .limit(1);
    if (live && isPublic(live, now)) return { kind: "pass" } as const;
    const [moved] = await tx
      .select({ slug: blogPost.slug, status: blogPost.status, scheduledAt: blogPost.scheduledAt })
      .from(blogPostSlugRedirect)
      .innerJoin(blogPost, eq(blogPost.id, blogPostSlugRedirect.postId))
      .where(eq(blogPostSlugRedirect.oldSlug, slug))
      .limit(1);
    return routeDecisionOf(live ?? null, moved ?? null, slug, now);
  });
}

type Lookup = (slug: string) => Promise<BlogRouteDecision>;

/**
 * The proxy's decision for a pathname, or null when it is not a post URL (BLG-071, the PRJ-070 pattern). Fails open:
 * a status read that throws or misses its deadline lets the request through to the page, which keeps its own
 * notFound() / redirect backstop.
 */
export async function blogRouteDecision(
  pathname: string,
  lookup: Lookup = (slug) => blogRouteStatus(slug, systemClock()),
  deadlineMs: number = ROUTE_STATUS_DEADLINE_MS,
): Promise<BlogRouteDecision | null> {
  const target = blogRouteTarget(pathname);
  if (target === null) return null;
  if (target === "malformed") return { kind: "missing" };
  // A segment that can never be a slug (live or old) is a 404 without a database read.
  if (!postSlugSchema.safeParse(target.slug).success) return { kind: "missing" };
  try {
    return await withDeadline(lookup(target.slug), deadlineMs, "blog route status read");
  } catch (error) {
    console.error("blog route status unavailable; serving the page", error);
    return { kind: "pass" };
  }
}
