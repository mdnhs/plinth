import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { testimonials, type MediaVariant } from "@/server/db/schema";
import { isUndefinedTable } from "./errors";

type KeyFields = { avatarKey: string | null; avatarVariants: MediaVariant[] | null };

/** Every upload key one testimonial stores (TST-013): the photo and its variants. */
export function testimonialKeys(row: KeyFields): Set<string> {
  const keys = new Set<string>();
  if (row.avatarKey) keys.add(row.avatarKey);
  for (const variant of row.avatarVariants ?? []) keys.add(variant.key);
  return keys;
}

const keyColumns = {
  avatarKey: testimonials.avatarKey,
  avatarVariants: testimonials.avatarVariants,
};

/** Every upload key one testimonial stores now; empty when it does not exist. */
export async function readTestimonialKeys(db: Db, id: string): Promise<Set<string>> {
  const [row] = await db.select(keyColumns).from(testimonials).where(eq(testimonials.id, id));
  return row ? testimonialKeys(row) : new Set();
}

/**
 * True when any testimonial stores `key`. Registered as the required `testimonials` upload key reference source
 * (TST-013), so other features' cleanups never delete a photo a testimonial holds. A database without the
 * `testimonials` table (migration not applied yet) holds no testimonial keys.
 */
export async function testimonialsReferenceUploadKey(db: Db, key: string): Promise<boolean> {
  try {
    const rows = await db.select(keyColumns).from(testimonials);
    return rows.some((row) => testimonialKeys(row).has(key));
  } catch (error) {
    if (isUndefinedTable(error)) return false;
    throw error;
  }
}
