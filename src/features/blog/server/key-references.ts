import { eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { blogPost, type BlogPostSnapshotRow } from "@/server/db/schema";
import { bodyImageSources } from "../schemas/post";
import { isUndefinedTable } from "./pg-errors";

type KeyFields = Pick<BlogPostSnapshotRow, "coverKey" | "coverVariants" | "ogImageKey" | "body">;

/** The width variants an inline image upload produces (BLG-013); the body stores one of them as `src`. */
const INLINE_VARIANT = /^(uploads\/\d{4}\/[0-9a-f-]{36})-w(?:480|960|1600)\.webp$/;

/**
 * The keys an inline image holds (BLG-015): its `src` and the sibling width variants processed with it, so removing
 * an image from the body also cleans the variants the body never names.
 */
function inlineImageKeys(src: string): string[] {
  const match = INLINE_VARIANT.exec(src);
  if (!match) return [src];
  return [480, 960, 1600].map((width) => `${match[1]}-w${width}.webp`);
}

/** Every upload key a snapshot stores (BLG-015): the cover and its variants, the share image, the inline images. */
export function postSnapshotKeys(snapshot: KeyFields): Set<string> {
  const keys = new Set<string>();
  if (snapshot.coverKey) keys.add(snapshot.coverKey);
  for (const variant of snapshot.coverVariants ?? []) keys.add(variant.key);
  if (snapshot.ogImageKey) keys.add(snapshot.ogImageKey);
  if (snapshot.body) {
    for (const src of bodyImageSources(snapshot.body))
      for (const key of inlineImageKeys(src)) keys.add(key);
  }
  return keys;
}

const keyColumns = {
  coverKey: blogPost.coverKey,
  coverVariants: blogPost.coverVariants,
  ogImageKey: blogPost.ogImageKey,
  body: blogPost.body,
  draft: blogPost.draft,
};

type KeyRow = KeyFields & { draft: KeyFields | null };

/** The keys of a row: its published columns and its draft. */
export function postRowKeys(row: KeyRow): Set<string> {
  const keys = postSnapshotKeys(row);
  if (row.draft) for (const key of postSnapshotKeys(row.draft)) keys.add(key);
  return keys;
}

/** Every upload key one post stores now (published columns and draft); empty when it does not exist. */
export async function readPostKeys(db: Db, id: string): Promise<Set<string>> {
  const [row] = await db.select(keyColumns).from(blogPost).where(eq(blogPost.id, id));
  return row ? postRowKeys(row) : new Set();
}

/**
 * True when any post stores `key` (published columns or draft). Registered as the `blog` upload key reference source
 * (BLG-015), so other features' cleanups never delete a key a post holds. A database without the `blog_post` table
 * (migration not applied yet) holds no blog keys.
 */
export async function blogReferencesUploadKey(db: Db, key: string): Promise<boolean> {
  try {
    const rows = await db.select(keyColumns).from(blogPost);
    return rows.some((row) => postRowKeys(row).has(key));
  } catch (error) {
    if (isUndefinedTable(error)) return false;
    throw error;
  }
}
