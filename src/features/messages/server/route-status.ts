import { eq } from "drizzle-orm";
import { getDb, type Db } from "@/server/db/client";
import {
  ROUTE_STATUS_DEADLINE_MS,
  ROUTE_STATUS_STATEMENT_TIMEOUT_MS,
  withDeadline,
  withStatementTimeout,
  type Tx,
} from "@/server/db/route-status";
import { contactSettings, profile, siteSettings } from "@/server/db/schema";
import { connectLinks, hasLetsTalkContent } from "../lib/visibility";
import { CONTACT_SETTINGS_DEFAULTS } from "../schemas/contact-settings";

export type ContactRouteDecision = { kind: "pass" } | { kind: "missing" };

/** `page` for `/contact`, `missing` for anything below it, null for other URLs. */
export function contactRouteTarget(pathname: string): "page" | "missing" | null {
  if (pathname === "/contact") return "page";
  if (pathname.startsWith("/contact/")) return "missing";
  return null;
}

/** Postgres "undefined table": a database without the migration reads as the defaults. */
const isUndefinedTable = (error: unknown) => {
  const code = (e: unknown) => (e && typeof e === "object" && "code" in e ? e.code : undefined);
  return code(error) === "42P01" || code((error as { cause?: unknown } | null)?.cause) === "42P01";
};

async function readStatus(tx: Tx): Promise<ContactRouteDecision> {
  let pageVisible = CONTACT_SETTINGS_DEFAULTS.pageVisible;
  let formEnabled = CONTACT_SETTINGS_DEFAULTS.formEnabled;
  try {
    const [row] = await tx
      .select({
        pageVisible: contactSettings.pageVisible,
        formEnabled: contactSettings.formEnabled,
      })
      .from(contactSettings)
      .where(eq(contactSettings.id, 1));
    if (row) ({ pageVisible, formEnabled } = row);
  } catch (error) {
    if (!isUndefinedTable(error)) throw error;
  }
  if (!pageVisible) return { kind: "missing" };
  const [[site], [owner]] = await Promise.all([
    tx.select({ email: siteSettings.contactEmail }).from(siteSettings).limit(1),
    tx
      .select({ links: profile.socialLinks, publishedAt: profile.publishedAt })
      .from(profile)
      .limit(1),
  ]);
  const socials = owner?.publishedAt ? connectLinks(owner.links ?? []) : [];
  const visible = hasLetsTalkContent({
    email: site?.email ?? null,
    formEnabled,
    socials,
    replyTimeLabel: "",
    bookCall: null,
  });
  return visible ? { kind: "pass" } : { kind: "missing" };
}

type Lookup = () => Promise<ContactRouteDecision>;

/**
 * The proxy's decision for `/contact` (MSG-080, OD-252), read straight from the database (no `"use cache"` in the
 * proxy, no HTTP hop): `pass` while the page is switched on and MSG-011 has content (an email, the form or a social
 * link of the published profile), else `missing` (a real 404); anything below `/contact` is `missing` without a read.
 * Fails open: a failing or slow read serves the page, which keeps its own `notFound()` backstop.
 */
export async function contactRouteDecision(
  pathname: string,
  lookup: Lookup = () =>
    withStatementTimeout(getDb() as Db, ROUTE_STATUS_STATEMENT_TIMEOUT_MS, readStatus),
  deadlineMs: number = ROUTE_STATUS_DEADLINE_MS,
): Promise<ContactRouteDecision | null> {
  const target = contactRouteTarget(pathname);
  if (target === null) return null;
  if (target === "missing") return { kind: "missing" };
  try {
    return await withDeadline(lookup(), deadlineMs, "contact route status read");
  } catch (error) {
    console.error("contact route status unavailable; serving the page", error);
    return { kind: "pass" };
  }
}
