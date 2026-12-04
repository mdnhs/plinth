import type { MetadataRoute } from "next";

export type RobotsOptions = {
  indexingEnabled?: boolean;
  sitemapEnabled?: boolean;
};

/** /robots.txt (SEO-004, SEO-028, SEO-030): crawlable unless indexing is switched off. */
export function buildRobots(
  siteUrl: string,
  options: RobotsOptions = {},
): MetadataRoute.Robots {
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
