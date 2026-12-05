import { unstable_rethrow } from "next/navigation";
import type { MetadataRoute } from "next";

export type RobotsOptions = {
  indexingEnabled?: boolean;
  sitemapEnabled?: boolean;
};

/** /robots.txt (SEO-004, SEO-028, SEO-030): crawlable unless indexing is switched off. */
export function buildRobots(siteUrl: string, options: RobotsOptions = {}): MetadataRoute.Robots {
  const indexingEnabled = options.indexingEnabled !== false;
  const sitemapEnabled = options.sitemapEnabled !== false;

  if (!indexingEnabled) {
    return {
      rules: { userAgent: "*", disallow: "/" },
    };
  }

  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/dev"] },
    ...(sitemapEnabled ? { sitemap: `${siteUrl.replace(/\/+$/, "")}/sitemap.xml` } : {}),
  };
}

/** The settings fields robots.txt and the sitemap depend on. */
export type SeoRouteSettings = { seo: { indexingEnabled: boolean; sitemapEnabled: boolean } };

/**
 * robots.txt from the current settings. When the settings cannot be read it logs and answers a conservative
 * disallow-all instead of a 500 (crawlers treat a 5xx robots.txt as disallow-all too; a site the owner hid must
 * never be opened by a database outage).
 */
export async function resolveRobots(
  siteUrl: string,
  readSettings: () => Promise<SeoRouteSettings>,
): Promise<MetadataRoute.Robots> {
  try {
    const settings = await readSettings();
    return buildRobots(siteUrl, {
      indexingEnabled: settings.seo.indexingEnabled,
      sitemapEnabled: settings.seo.sitemapEnabled,
    });
  } catch (error) {
    // A Next prerender abort is not a read failure (SEO-032).
    unstable_rethrow(error);
    console.error("robots.txt: settings read failed, serving disallow-all:", error);
    return buildRobots(siteUrl, { indexingEnabled: false });
  }
}
