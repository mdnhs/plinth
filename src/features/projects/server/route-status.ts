import { and, eq, isNotNull } from "drizzle-orm";
import { getDb, type Db } from "@/server/db/client";
import {
  ROUTE_STATUS_DEADLINE_MS,
  ROUTE_STATUS_STATEMENT_TIMEOUT_MS,
  withDeadline,
  withStatementTimeout,
  type Tx,
} from "@/server/db/route-status";
import { project, projectSlugRedirect } from "@/server/db/schema";
import { hasCaseStudy, listedProjects } from "../lib/visibility";
import { projectSlugSchema } from "../schemas/project";

export type ProjectRouteTarget = { list: true } | { slug: string };
export type ProjectRouteDecision =
  { kind: "pass" } | { kind: "redirect"; to: string } | { kind: "missing" };

// One segment under /projects, except the list page's own Open Graph image route (`opengraph-image-<hash>`).
const DETAIL = /^\/projects\/(?!opengraph-image-[a-z0-9]+$)([^/]+)$/;

/** Which projects URL the proxy checks: `/projects`, a detail page, or none. */
export function projectRouteTarget(pathname: string): ProjectRouteTarget | null | "malformed" {
  if (pathname === "/projects") return { list: true };
  const match = DETAIL.exec(pathname);
  if (!match) return null;
  try {
    return { slug: decodeURIComponent(match[1]!) };
  } catch {
    return "malformed";
  }
}

// Published rows always have a year (the public reads skip any without one).
const published = and(eq(project.status, "published"), isNotNull(project.year));

/**
 * The status of a projects URL, read straight from the database (PRJ-008, PRJ-069, PRJ-070): no `"use cache"` (it
 * cannot run in the proxy) and no HTTP hop (a CDN could serve a cached API answer for minutes after a publish), so a
 * write is visible on the next request. The visibility decisions are the shared `lib/visibility.ts` rules:
 * - list: `pass` while `listedProjects` is not empty (a published project shown on the homepage), else `missing`;
 * - slug: `pass` for a published project with `hasCaseStudy`; an old slug of such a project redirects to its current
 *   slug; everything else (unknown, draft, case study off, old slug of a case-study-off project) is `missing`.
 * Each statement runs under `ROUTE_STATUS_STATEMENT_TIMEOUT_MS`.
 */
export async function readProjectRouteStatus(
  db: Db,
  target: ProjectRouteTarget,
): Promise<ProjectRouteDecision> {
  return withStatementTimeout(db, ROUTE_STATUS_STATEMENT_TIMEOUT_MS, (tx) =>
    readStatus(tx, target),
  );
}

async function readStatus(db: Tx, target: ProjectRouteTarget): Promise<ProjectRouteDecision> {
  if ("list" in target) {
    const rows = await db
      .select({ showOnHomepage: project.showOnHomepage })
      .from(project)
      .where(and(published, eq(project.showOnHomepage, true)))
      .limit(1);
    return listedProjects(rows).length > 0 ? { kind: "pass" } : { kind: "missing" };
  }
  const [live] = await db
    .select({ showCaseStudy: project.showCaseStudy })
    .from(project)
    .where(and(published, eq(project.slug, target.slug)))
    .limit(1);
  if (live) return hasCaseStudy(live) ? { kind: "pass" } : { kind: "missing" };
  const [moved] = await db
    .select({ slug: project.slug, showCaseStudy: project.showCaseStudy })
    .from(projectSlugRedirect)
    .innerJoin(project, eq(project.id, projectSlugRedirect.projectId))
    .where(and(eq(projectSlugRedirect.oldSlug, target.slug), published))
    .limit(1);
  if (moved && hasCaseStudy(moved) && moved.slug !== target.slug)
    return { kind: "redirect", to: moved.slug };
  return { kind: "missing" };
}

type Lookup = (target: ProjectRouteTarget) => Promise<ProjectRouteDecision>;

/**
 * The proxy's decision for a pathname, or null when it is not a projects URL (PRJ-070). Fails open: if the status read
 * throws (database unreachable, statement timeout, a database without the `project` table) or misses its
 * `deadlineMs`, the request goes on to the page, which keeps its own notFound() / redirect backstop, rather than
 * turning every projects URL into a 500, a false 404 or a multi-second wait.
 */
export async function projectRouteDecision(
  pathname: string,
  lookup: Lookup = (target) => readProjectRouteStatus(getDb(), target),
  deadlineMs: number = ROUTE_STATUS_DEADLINE_MS,
): Promise<ProjectRouteDecision | null> {
  const target = projectRouteTarget(pathname);
  if (target === null) return null;
  if (target === "malformed") return { kind: "missing" };
  // A segment that can never be a slug (live or old) is a 404 without a database read, so junk URLs cost no query.
  if ("slug" in target && !projectSlugSchema.safeParse(target.slug).success)
    return { kind: "missing" };
  try {
    return await withDeadline(lookup(target), deadlineMs, "projects route status read");
  } catch (error) {
    console.error("projects route status unavailable; serving the page", error);
    return { kind: "pass" };
  }
}
