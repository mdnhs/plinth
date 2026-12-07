import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { technologies, type MediaVariant } from "@/server/db/schema";
import { isUndefinedTable } from "./errors";

type KeyFields = { logoKey: string | null; logoVariants: MediaVariant[] | null };

/** Every upload key one technology stores (TEC-015): the logo and its variants. */
export function technologyKeys(tech: KeyFields): Set<string> {
  const keys = new Set<string>();
  if (tech.logoKey) keys.add(tech.logoKey);
  for (const variant of tech.logoVariants ?? []) keys.add(variant.key);
  return keys;
}

const keyColumns = { logoKey: technologies.logoKey, logoVariants: technologies.logoVariants };

/** Every upload key one technology stores now; empty when it does not exist. */
export async function readTechnologyKeys(db: Db, id: string): Promise<Set<string>> {
  const [row] = await db.select(keyColumns).from(technologies).where(eq(technologies.id, id));
  return row ? technologyKeys(row) : new Set();
}

/**
 * True when any technology stores `key`. Registered as the required `tech-stack` upload key reference source
 * (TEC-015), so other features' cleanups never delete a logo a technology holds. A database without the
 * `technologies` table (migration not applied yet) holds no tech stack keys.
 */
export async function techStackReferencesUploadKey(db: Db, key: string): Promise<boolean> {
  try {
    const rows = await db.select(keyColumns).from(technologies);
    return rows.some((row) => technologyKeys(row).has(key));
  } catch (error) {
    if (isUndefinedTable(error)) return false;
    throw error;
  }
}
