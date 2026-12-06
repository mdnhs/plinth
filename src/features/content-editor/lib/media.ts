import type { GalleryItemRow } from "@/server/db/schema";

/** The public URL of a stored key, or null without a storage base URL. */
export function mediaUrl(base: string | null, key: string | null | undefined): string | null {
  if (!base || !key) return null;
  return `${base.replace(/\/+$/, "")}/${key.replace(/^\/+/, "")}`;
}

/** The variant shown in a tile (at least 424px wide for the 212px tile at 2x). */
export function thumbKey(photo: GalleryItemRow): string {
  const sorted = [...photo.variants].sort((a, b) => a.width - b.width);
  return sorted.find((v) => v.width >= 424)?.key ?? sorted.at(-1)?.key ?? photo.key;
}
