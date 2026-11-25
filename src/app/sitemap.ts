import type { MetadataRoute } from "next";
import { buildSitemap } from "@/features/seo";
import { getEnv } from "@/server/env";

/** /sitemap.xml (SEO-003): static pages plus every source registered with `registerSitemapSource`. */
export default function sitemap(): Promise<MetadataRoute.Sitemap> {
  return buildSitemap(getEnv().NEXT_PUBLIC_SITE_URL);
}
