/**
 * Detail gallery tiles (EXP-065, OD-105): photo indexes for the large row and the small row; with more than six
 * photos the last small tile carries "+N VIEW ALL" (N = photos not drawn as tiles) and opens photo 7.
 */
export function galleryTiles(count: number): {
  large: number[];
  small: number[];
  more: { count: number; open: number } | null;
} {
  const indexes = Array.from({ length: Math.min(count, 6) }, (_, i) => i);
  return {
    large: indexes.slice(0, 2),
    small: indexes.slice(2),
    more: count > 6 ? { count: count - 6, open: 6 } : null,
  };
}

/** `?photo=<1..N>` to a 0-based index; anything else is ignored (EXP-066). */
export function parsePhotoParam(value: string | null | undefined, count: number): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 && n <= count ? n - 1 : null;
}
