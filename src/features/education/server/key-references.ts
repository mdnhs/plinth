import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { education, type MediaVariant } from "@/server/db/schema";
import { isUndefinedTable } from "./errors";

type KeyFields = { logoKey: string | null; logoVariants: MediaVariant[] | null };

/** Every upload key one entry stores (EDU-013): the logo and its variants. */
export function educationEntryKeys(entry: KeyFields): Set<string> {
  const keys = new Set<string>();
  if (entry.logoKey) keys.add(entry.logoKey);
  for (const variant of entry.logoVariants ?? []) keys.add(variant.key);
  return keys;
}

const keyColumns = { logoKey: education.logoKey, logoVariants: education.logoVariants };

/** Every upload key one entry stores now; empty when it does not exist. */
export async function readEducationKeys(db: Db, id: string): Promise<Set<string>> {
  const [row] = await db.select(keyColumns).from(education).where(eq(education.id, id));
  return row ? educationEntryKeys(row) : new Set();
}

/**
 * True when any education entry stores `key`. Registered as the required `education` upload key reference source
 * (EDU-013), so Experience, Projects, profile and settings cleanups never delete a logo an entry holds. A database
 * without the `education` table (migration not applied yet) holds no education keys.
 */
export async function educationReferencesUploadKey(db: Db, key: string): Promise<boolean> {
  try {
    const rows = await db.select(keyColumns).from(education);
    return rows.some((row) => educationEntryKeys(row).has(key));
  } catch (error) {
    if (isUndefinedTable(error)) return false;
    throw error;
  }
}
