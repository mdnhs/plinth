import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/server/db/client";
import {
  ROUTE_STATUS_DEADLINE_MS,
  ROUTE_STATUS_STATEMENT_TIMEOUT_MS,
  withDeadline,
  withStatementTimeout,
} from "@/server/db/route-status";
import { sitePages } from "@/server/db/schema";
import { isPagePublic } from "../lib/visibility";
import type { ContentPageKey } from "../schemas/pages";
import { isUndefinedTable } from "./errors";

export type PageRouteDecision = { kind: "pass" } | { kind: "missing" };

const ROUTES: Record<string, ContentPageKey> = {
  "/about": "about",
  "/privacy": "privacy",
  "/terms": "terms",
};

/** Which page a pathname is (`/about`, `/privacy`, `/terms`), or null. */
export function pageRouteKey(pathname: string): ContentPageKey | null {
  return ROUTES[pathname] ?? null;
}

/**
 * Whether a page is public, read straight from the database (PGS-072): no `"use cache"` (it cannot run in the proxy)
 * and no HTTP hop, so a save that shows or hides the page is visible on the next request. The rule is the one
 * visibility module (PGS-008). A database without `site_pages` has no public page. The statement runs under
 * `ROUTE_STATUS_STATEMENT_TIMEOUT_MS`.
 */
export async function readPageRouteStatus(db: Db, key: ContentPageKey): Promise<PageRouteDecision> {
  try {
    return await withStatementTimeout(db, ROUTE_STATUS_STATEMENT_TIMEOUT_MS, async (tx) => {
      const [row] = await tx
        .select({
          key: sitePages.key,
          visible: sitePages.visible,
          intro: sitePages.intro,
          body: sitePages.body,
        })
        .from(sitePages)
        .where(eq(sitePages.key, key))
        .limit(1);
      return isPagePublic(row ?? null) ? { kind: "pass" } : { kind: "missing" };
    });
  } catch (error) {
    if (isUndefinedTable(error)) return { kind: "missing" };
    throw error;
  }
}

type Lookup = (key: ContentPageKey) => Promise<PageRouteDecision>;

/**
 * The proxy's decision for `/about`, `/privacy` and `/terms` (PGS-072), or null for any other path. The pages are
 * prerendered (PGS-113), so a `notFound()` in them cannot change a cached 200 into a 404 status after a hide; the proxy
 * answers a real 404 before rendering, as for Experience and Projects. Fails open: a failing or slow read (past
 * `deadlineMs`) lets the request through to the page, which keeps its own `notFound()` backstop.
 */
export async function pageRouteDecision(
  pathname: string,
  lookup: Lookup = (key) => readPageRouteStatus(getDb(), key),
  deadlineMs: number = ROUTE_STATUS_DEADLINE_MS,
): Promise<PageRouteDecision | null> {
  const key = pageRouteKey(pathname);
  if (!key) return null;
  try {
    return await withDeadline(lookup(key), deadlineMs, "pages route status read");
  } catch (error) {
    console.error("pages route status unavailable; serving the page", error);
    return { kind: "pass" };
  }
}
