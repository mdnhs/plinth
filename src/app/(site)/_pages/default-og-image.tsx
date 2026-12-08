import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";

// PGS-083, PGS-093, OD-220: the site's default share image for About, Privacy and Terms (no per-page image in this
// slice). Each route re-exports it from its own `opengraph-image.tsx`: the page's `openGraph` metadata would otherwise
// drop the image the (site) root segment provides.
export const size = ogImageSize;
export const contentType = ogImageContentType;

export default function Image() {
  return defaultOgImage();
}
