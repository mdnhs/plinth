import type { MetadataRoute } from "next";
import { buildRobots } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

/** /robots.txt (SEO-004, SEO-028, SEO-030). */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const settings = await getSiteSettings();
  return buildRobots(getEnv().NEXT_PUBLIC_SITE_URL, {
    indexingEnabled: settings.seo.indexingEnabled,
    sitemapEnabled: settings.seo.sitemapEnabled,
  });
}
