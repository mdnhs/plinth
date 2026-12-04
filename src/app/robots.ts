import type { MetadataRoute } from "next";
import { resolveRobots } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

/** /robots.txt (SEO-004, SEO-028, SEO-030): disallow-all when settings cannot be read. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  return resolveRobots(getEnv().NEXT_PUBLIC_SITE_URL, getSiteSettings);
}
