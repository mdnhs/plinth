import type { MetadataRoute } from "next";
// Registers the Experience, Projects and Blog sitemap sources (EXP-076, PRJ-077, BLG-078).
import "@/features/experience";
import "@/features/projects";
// Registers the About, Privacy and Terms sitemap source (PGS-100).
import "@/features/pages";
import "@/features/blog";
import { resolveSitemap } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

/** /sitemap.xml (SEO-003, SEO-028): empty when switched off; static pages only when settings cannot be read. */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  return resolveSitemap(getEnv().NEXT_PUBLIC_SITE_URL, getSiteSettings);
}
