import type { MetadataRoute } from "next";
import { buildSitemap } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

/** /sitemap.xml (SEO-003, SEO-028): empty when sitemap generation is switched off. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const settings = await getSiteSettings();
  if (!settings.seo.sitemapEnabled) return [];
  return buildSitemap(getEnv().NEXT_PUBLIC_SITE_URL);
}
