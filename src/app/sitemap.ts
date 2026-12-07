import type { MetadataRoute } from "next";
// Registers the Experience, Projects and Contact page sitemap sources (EXP-076, PRJ-077, MSG-082).
import "@/features/experience";
import "@/features/messages";
import "@/features/projects";
import { resolveSitemap } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

/** /sitemap.xml (SEO-003, SEO-028): empty when switched off; static pages only when settings cannot be read. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return resolveSitemap(getEnv().NEXT_PUBLIC_SITE_URL, getSiteSettings);
}
