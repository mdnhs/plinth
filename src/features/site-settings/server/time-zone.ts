import { and, eq, isNull } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import { siteSettings } from "@/server/db/schema";
import { canonicalTimeZone, DEFAULT_TIME_ZONE } from "@/shared/lib/time-zone";

const ROW_ID = 1;

/** The stored site time zone (OD-189), or `UTC` while none is stored or the stored one is unknown. */
export async function readSiteTimeZone(db: Db): Promise<string> {
  const [row] = await db
    .select({ timeZone: siteSettings.timeZone })
    .from(siteSettings)
    .where(eq(siteSettings.id, ROW_ID));
  return (row?.timeZone && canonicalTimeZone(row.timeZone)) || DEFAULT_TIME_ZONE;
}

/** The stored site time zone in its canonical spelling, or null while none is stored (OD-189: the blog editor then
 * uses the browser's zone, which its first save stores). */
export async function readStoredSiteTimeZone(db: Db): Promise<string | null> {
  const [row] = await db
    .select({ timeZone: siteSettings.timeZone })
    .from(siteSettings)
    .where(eq(siteSettings.id, ROW_ID));
  return (row?.timeZone && canonicalTimeZone(row.timeZone)) || null;
}

/** Cached read of the site time zone, tagged `site-settings` (public dates are shown in it). */
export async function getSiteTimeZone(): Promise<string> {
  "use cache";
  cacheTag(cacheTags.siteSettings);
  cacheLife("max");
  return readSiteTimeZone(getDb());
}

/**
 * Stores `zone` as the site time zone only while none is stored (OD-189: the owner's browser zone on the first blog
 * post save). Outside the Settings editor's optimistic lock (version unchanged, as the SEO check record) and never
 * creates the row. Answers true when it was stored; then `site-settings` is revalidated (public dates move).
 */
export async function adoptSiteTimeZone(zone: string, deps: { db?: Db } = {}): Promise<boolean> {
  const canonical = canonicalTimeZone(zone);
  if (!canonical) return false;
  const db = deps.db ?? getDb();
  const rows = await db
    .update(siteSettings)
    .set({ timeZone: canonical })
    .where(and(eq(siteSettings.id, ROW_ID), isNull(siteSettings.timeZone)))
    .returning({ id: siteSettings.id });
  if (rows.length === 0) return false;
  await commitAndRevalidate([cacheTags.siteSettings], async () => undefined);
  return true;
}
