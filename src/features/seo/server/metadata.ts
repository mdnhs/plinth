import type { Metadata } from "next";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

export type MetadataInput = {
  title?: string;
  description?: string;
  /** Site-relative path of the page, starting with "/" (query and fragment are dropped). */
  path: string;
  /** Explicit Open Graph / Twitter image. Without it the default `opengraph-image` route is used. */
  image?: string;
  type?: "website" | "article";
};

type SiteText = { title: string; description: string };
export type MetadataDeps = { getSettings?: () => Promise<SiteText>; siteUrl?: string };

/**
 * Absolute canonical URL of a site path (SEO-002): no query, no fragment, no duplicate or trailing slash, and the
 * home page is the bare site URL. Throws for anything that is not a site-relative path ("//host", "https://...").
 */
export function canonicalUrl(path: string, siteUrl: string): string {
  const base = siteUrl.replace(/\/+$/, "");
  if (path !== "" && (!path.startsWith("/") || path.startsWith("//")))
    throw new Error(`Not a site-relative path: ${path}`);
  const pathname = new URL(path || "/", "http://canonical.invalid").pathname
    .replace(/\/{2,}/g, "/")
    .replace(/\/+$/, "");
  return base + pathname;
}

async function resolve(deps: MetadataDeps) {
  const settings = await (deps.getSettings ?? getSiteSettings)();
  const siteUrl = deps.siteUrl ?? getEnv().NEXT_PUBLIC_SITE_URL;
  return { settings, siteUrl, template: `%s | ${settings.title}` };
}

/** Site-wide defaults for the public root layout: metadataBase, title default and template, description. */
export async function buildRootMetadata(deps: MetadataDeps = {}): Promise<Metadata> {
  const { settings, siteUrl, template } = await resolve(deps);
  return {
    metadataBase: new URL(siteUrl),
    title: { default: settings.title, template },
    ...(settings.description ? { description: settings.description } : {}),
  };
}

/**
 * Page metadata (SEO-001, SEO-002) from the cached site settings: title `<title> | <site title>` (the site title
 * alone without one), description falling back to the site description, absolute canonical URL, Open Graph and
 * Twitter fields. Cached reads only, so a page using it keeps its static shell.
 */
export async function buildMetadata(
  input: MetadataInput,
  deps: MetadataDeps = {},
): Promise<Metadata> {
  const { settings, siteUrl, template } = await resolve(deps);
  const title = input.title ? `${input.title} | ${settings.title}` : settings.title;
  const description = input.description || settings.description || undefined;
  const url = canonicalUrl(input.path, siteUrl);
  const text = { title, ...(description ? { description } : {}) };
  return {
    metadataBase: new URL(siteUrl),
    title: { absolute: title, template },
    ...(description ? { description } : {}),
    alternates: { canonical: url },
    openGraph: {
      type: input.type ?? "website",
      url,
      siteName: settings.title,
      ...text,
      ...(input.image ? { images: [{ url: input.image }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      ...text,
      ...(input.image ? { images: [input.image] } : {}),
    },
  };
}
