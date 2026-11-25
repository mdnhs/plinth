import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";

// Default Open Graph image of the public site (SEO-005). In the (site) group so only public pages link it (the dev
// gallery's root layout has no metadataBase). Inside a route group Next serves it at /opengraph-image-<hash>; pages
// link it through their og:image / twitter:image tags.
export const size = ogImageSize;
export const contentType = ogImageContentType;

export default function Image() {
  return defaultOgImage();
}
