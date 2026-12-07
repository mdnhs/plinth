import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { sitePages, type SitePageKey } from "@/server/db/schema";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import { bodyImageKeys } from "../schemas/pages";
import { isUndefinedTable } from "./errors";

/** Every upload key one page body stores (PGS-007): the image sources of its rich text. */
export function pageKeys(row: { body: RichTextDoc | null }): Set<string> {
  return new Set(bodyImageKeys(row.body));
}

/** Every upload key one page stores now; empty when it has no row. */
export async function readPageKeys(db: Db, key: SitePageKey): Promise<Set<string>> {
  const [row] = await db
    .select({ body: sitePages.body })
    .from(sitePages)
    .where(eq(sitePages.key, key));
  return row ? pageKeys(row) : new Set();
}

/**
 * True when any page body stores `key`. Registered as the `pages` upload key reference source (PGS-007), so other
 * features' cleanups never delete an image a page shows. A database without `site_pages` holds no keys.
 */
export async function pagesReferencesUploadKey(db: Db, key: string): Promise<boolean> {
  try {
    const rows = await db.select({ body: sitePages.body }).from(sitePages);
    return rows.some((row) => pageKeys(row).has(key));
  } catch (error) {
    if (isUndefinedTable(error)) return false;
    throw error;
  }
}
