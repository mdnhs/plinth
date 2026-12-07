import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";

// PGS-083, PGS-093, OD-220: the site's default share image (no per-page image in this slice). The page's own
// `openGraph` metadata would otherwise drop the image the (site) root segment provides.
export const size = ogImageSize;
export const contentType = ogImageContentType;

export default function Image() {
  return defaultOgImage();
}
