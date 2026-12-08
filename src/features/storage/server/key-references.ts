import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { siteSettings } from "@/server/db/schema";

/** Answers whether one feature still stores an upload key (its published values or its drafts). */
export type UploadKeyReferenceSource = (db: Db, key: string) => Promise<boolean>;

/**
 * Every feature that stores upload keys (EXP-005, PRO-011, PRJ-013, EDU-013, TEC-015, PGS-007, BLG-015, TST-013). A delete only goes
 * ahead when each of them has registered and answered "no"; a missing source counts as "referenced", so a bundle that
 * did not load a feature can never delete that feature's objects.
 */
export const REQUIRED_UPLOAD_KEY_SOURCES = [
  "profile",
  "experience",
  "projects",
  "education",
  "tech-stack",
  "pages",
  "blog",
  "testimonials",
  "site-settings",
] as const;

const sources = new Map<string, UploadKeyReferenceSource>();

/** Registers (or with `null` removes) a feature's reference check; each feature registers from its `index.ts`. */
export function registerUploadKeyReferenceSource(
  name: string,
  source: UploadKeyReferenceSource | null,
): void {
  if (source) sources.set(name, source);
  else sources.delete(name);
}

/**
 * True when any feature stores `key`, when a lookup fails, or when a required source is not registered. Every
 * object delete path (media processing, role deletion) asks this before deleting.
 */
export async function isUploadKeyReferencedAnywhere(db: Db, key: string): Promise<boolean> {
  for (const name of REQUIRED_UPLOAD_KEY_SOURCES) {
    if (!sources.has(name)) {
      console.error("upload key references: source not registered, object kept", name);
      return true;
    }
  }
  for (const [name, source] of sources) {
    try {
      if (await source(db, key)) return true;
    } catch (error) {
      console.error("upload key references: lookup failed, object kept", name, error);
      return true;
    }
  }
  return false;
}

/** The site share image (settings own no other upload key). */
registerUploadKeyReferenceSource("site-settings", async (db, key) => {
  const [row] = await db
    .select({ ogImageKey: siteSettings.ogImageKey })
    .from(siteSettings)
    .where(eq(siteSettings.id, 1));
  return row?.ogImageKey === key;
});
