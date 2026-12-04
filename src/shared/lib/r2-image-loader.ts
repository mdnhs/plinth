import type { ImageLoaderProps } from "next/image";

/** Standard square avatar widths generated in R2 as WebP variants (`PRO-012`). */
export const PROFILE_AVATAR_WIDTHS = [128, 256, 512] as const;

const VARIANT_KEY_RE = /^(.*)-w\d+\.webp$/i;

/**
 * Selects the smallest generated variant width `>= requestedWidth` (or the largest available width
 * when every variant is smaller than the request, `PRO-013`).
 */
export function selectVariantWidth(requestedWidth: number, available: readonly number[]): number {
  const sorted = [...available].filter((w) => w > 0).sort((a, b) => a - b);
  if (sorted.length === 0) return requestedWidth;
  for (const width of sorted) {
    if (width >= requestedWidth) return width;
  }
  return sorted[sorted.length - 1]!;
}

/**
 * Custom `next/image` loader for runtime-configured R2 public URLs (`PRO-013`).
 * - Local paths (`/design-system/...`, `/...`) pass through unchanged.
 * - Pre-built R2 WebP variant URLs (`...-w512.webp`) map cleanly to the smallest matching variant
 *   (`-w128.webp`, `-w256.webp`, `-w512.webp`) without relying on build-time `remotePatterns`.
 * - Arbitrary remote URLs pass through unchanged.
 */
export function r2ImageLoader({ src, width }: ImageLoaderProps): string {
  if (!src) return src;
  if (src.startsWith("/")) return src;
  const qIndex = src.indexOf("?");
  const base = qIndex === -1 ? src : src.slice(0, qIndex);
  const query = qIndex === -1 ? "" : src.slice(qIndex);
  const match = VARIANT_KEY_RE.exec(base);
  if (!match) return src;
  const targetWidth = selectVariantWidth(width, PROFILE_AVATAR_WIDTHS);
  return `${match[1]}-w${targetWidth}.webp${query}`;
}

