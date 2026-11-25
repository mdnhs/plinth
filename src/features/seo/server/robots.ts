import type { MetadataRoute } from "next";

/** /robots.txt (SEO-004): the public site is crawlable; admin, API and dev routes are not. */
export function buildRobots(siteUrl: string): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api", "/dev"] },
    sitemap: `${siteUrl.replace(/\/+$/, "")}/sitemap.xml`,
  };
}
