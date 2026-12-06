import { and, eq, isNotNull, sql } from "drizzle-orm";
import { getDb, type Db } from "@/server/db/client";
import { experience, experienceSlugRedirect } from "@/server/db/schema";

export type ExperienceRouteTarget = { list: true } | { slug: string };
export type ExperienceRouteDecision =
  { kind: "pass" } | { kind: "redirect"; to: string } | { kind: "missing" };

// One segment under /experience, except the list page's own Open Graph image route (`opengraph-image-<hash>`).
const DETAIL = /^\/experience\/(?!opengraph-image-[a-z0-9]+$)([^/]+)$/;

/** Which experience URL the proxy checks: `/experience`, a detail page, or none. */
export function experienceRouteTarget(
  pathname: string,
): ExperienceRouteTarget | null | "malformed" {
  if (pathname === "/experience") return { list: true };
  const match = DETAIL.exec(pathname);
  if (!match) return null;
  try {
    return { slug: decodeURIComponent(match[1]!) };
  } catch {
    return "malformed";
  }
}

/** Server-side cap on each statement of the proxy's status read; Postgres cancels it past this (SQLSTATE 57014). */
export const ROUTE_STATUS_STATEMENT_TIMEOUT_MS = 1000;
/**
 * Overall client-side deadline for the proxy's status read, including waiting for a pooled connection (the pool's
 * own connect timeout is 5 s). Past it the proxy fails open, so a slow or unreachable database adds at most this.
 */
export const ROUTE_STATUS_DEADLINE_MS = 1500;

type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Runs `fn` in a transaction with `SET LOCAL statement_timeout`, so the server cancels a slow statement and frees the
 * connection. The setting is transaction-local: it never leaks to other users of the pooled connection (safe with the
 * Neon pooler in transaction mode).
 */
export async function withStatementTimeout<T>(
  db: Db,
  ms: number,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const timeout = Math.max(1, Math.floor(ms));
  return db.transaction(async (tx) => {
    await tx.execute(sql.raw(`set local statement_timeout = ${timeout}`));
    return fn(tx);
  });
}

const published = and(eq(experience.status, "published"), isNotNull(experience.startMonth));

/**
 * The status of an experience URL, read straight from the database (EXP-007, EXP-069): no `"use cache"` (it cannot
 * run in the proxy) and no HTTP hop (a CDN could serve a cached API answer for minutes after a publish), so a write
 * is visible on the next request. Small indexed queries: one for the list, one or two for a detail page.
 * - list: `pass` while at least one published role is shown on the homepage, else `missing`;
 * - slug: `pass` for a published role with its details page on; an old slug of such a role redirects to its current
 *   slug; everything else (unknown, draft, details off, old slug of a details-off role) is `missing`.
 * Each statement runs under `ROUTE_STATUS_STATEMENT_TIMEOUT_MS`.
 */
export async function readExperienceRouteStatus(
  db: Db,
  target: ExperienceRouteTarget,
): Promise<ExperienceRouteDecision> {
  return withStatementTimeout(db, ROUTE_STATUS_STATEMENT_TIMEOUT_MS, (tx) =>
    readStatus(tx, target),
  );
}

async function readStatus(db: Tx, target: ExperienceRouteTarget): Promise<ExperienceRouteDecision> {
  if ("list" in target) {
    const [row] = await db
      .select({ id: experience.id })
      .from(experience)
      .where(and(published, eq(experience.showOnHomepage, true)))
      .limit(1);
    return row ? { kind: "pass" } : { kind: "missing" };
  }
  const [live] = await db
    .select({ showDetailsLink: experience.showDetailsLink })
    .from(experience)
    .where(and(published, eq(experience.slug, target.slug)))
    .limit(1);
  if (live) return live.showDetailsLink ? { kind: "pass" } : { kind: "missing" };
  const [moved] = await db
    .select({ slug: experience.slug, showDetailsLink: experience.showDetailsLink })
    .from(experienceSlugRedirect)
    .innerJoin(experience, eq(experience.id, experienceSlugRedirect.experienceId))
    .where(and(eq(experienceSlugRedirect.oldSlug, target.slug), published))
    .limit(1);
  if (moved?.showDetailsLink && moved.slug !== target.slug)
    return { kind: "redirect", to: moved.slug };
  return { kind: "missing" };
}

type Lookup = (target: ExperienceRouteTarget) => Promise<ExperienceRouteDecision>;

/**
 * The proxy's decision for a pathname, or null when it is not an experience URL. Fails open: if the status read
 * throws (database unreachable, statement timeout) or misses its `deadlineMs`, the request goes on to the page, which
 * still has its own notFound() / redirect backstop, rather than turning every experience URL into a 500, a false 404
 * or a multi-second wait (N3).
 */
export async function experienceRouteDecision(
  pathname: string,
  lookup: Lookup = (target) => readExperienceRouteStatus(getDb(), target),
  deadlineMs: number = ROUTE_STATUS_DEADLINE_MS,
): Promise<ExperienceRouteDecision | null> {
  const target = experienceRouteTarget(pathname);
  if (target === null) return null;
  if (target === "malformed") return { kind: "missing" };
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error(`experience route status read exceeded ${deadlineMs} ms`)),
      deadlineMs,
    );
  });
  try {
    return await Promise.race([lookup(target), deadline]);
  } catch (error) {
    console.error("experience route status unavailable; serving the page", error);
    return { kind: "pass" };
  } finally {
    clearTimeout(timer);
  }
}
