// Static thumbnails exported from the Figma `Cover BG / <Name>` components (section 133:312).
// One WebP per registry slug lives in `public/cover-backgrounds/<slug>.webp`.

export const COVER_THUMBNAIL_DIR = "/cover-backgrounds";

export function coverThumbnailSrc(slug: string): string {
  return `${COVER_THUMBNAIL_DIR}/${slug}.webp`;
}
