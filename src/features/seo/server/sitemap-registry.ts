import type { MetadataRoute } from "next";
import { canonicalUrl } from "./metadata";

export type SitemapEntry = { path: string; lastModified?: Date };
export type SitemapSource = () => Promise<SitemapEntry[]>;

/** Public pages that exist without any content slice. Slices add theirs with `registerSitemapSource`. */
export const staticSitemapPaths: readonly string[] = ["/"];

const sources: SitemapSource[] = [];

/**
 * Adds a slice's URLs to /sitemap.xml (SEO-003). Call it at module scope of a file that `src/app/sitemap.ts`
 * imports. A source must read through cached ('use cache', tagged) queries, so the sitemap stays cacheable and is
 * revalidated with the slice's tag.
 */
export function registerSitemapSource(source: SitemapSource): void {
  sources.push(source);
}

/** Test-only: forget registered sources. */
export function clearSitemapSourcesForTests(): void {
  sources.length = 0;
}

/**
 * Static pages plus every registered source, as absolute canonical URLs, first occurrence wins. A failing source or
 * an entry outside the site is logged and skipped, so one broken slice never takes down /sitemap.xml.
 */
export async function buildSitemap(siteUrl: string): Promise<MetadataRoute.Sitemap> {
  const results = await Promise.allSettled(sources.map((source) => source()));
  const entries: SitemapEntry[] = staticSitemapPaths.map((path) => ({ path }));
  for (const result of results) {
    if (result.status === "fulfilled") entries.push(...result.value);
    else console.error("sitemap source failed, its URLs are left out:", result.reason);
  }
  const seen = new Map<string, MetadataRoute.Sitemap[number]>();
  for (const entry of entries) {
    let url: string;
    try {
      url = canonicalUrl(entry.path, siteUrl);
    } catch (error) {
      console.error("sitemap entry skipped:", error);
      continue;
    }
    if (!seen.has(url))
      seen.set(url, { url, ...(entry.lastModified ? { lastModified: entry.lastModified } : {}) });
  }
  return [...seen.values()];
}
