import type { Metadata } from "next";
import { getPublishedProfile } from "@/features/profile";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

export type MetadataInput = {
  title?: string;
  description?: string;
  /** Site-relative path of the page, starting with "/" (query and fragment are dropped). */
  path: string;
  /** Explicit Open Graph / Twitter image. Without it the stored site OG image or `opengraph-image` is used. */
  image?: string;
  type?: "website" | "article";
};

export type SiteText = {
  title: string;
  description: string;
  seo?: {
    metaTitle?: string | null;
    ogImageKey?: string | null;
    titleTemplate?: string | null;
    indexingEnabled?: boolean;
    canonicalEnabled?: boolean;
  };
  storage?: {
    publicBaseUrl?: string | null;
  };
};

export type MetadataDeps = {
  getSettings?: () => Promise<SiteText>;
  siteUrl?: string;
  /** The published profile picture URL, used as the site icon; null when there is none. */
  getAvatarUrl?: () => Promise<string | null>;
};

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

function configuredOgUrl(settings: SiteText): string | undefined {
  const key = settings.seo?.ogImageKey;
  const base = settings.storage?.publicBaseUrl;
  if (!key || !base) return undefined;
  return `${base.replace(/\/+$/, "")}/${key.replace(/^\/+/, "")}`;
}

async function defaultAvatarUrl(): Promise<string | null> {
  return (await getPublishedProfile())?.avatarUrl ?? null;
}

async function resolve(deps: MetadataDeps) {
  const settings = await (deps.getSettings ?? getSiteSettings)();
  const siteUrl = deps.siteUrl ?? getEnv().NEXT_PUBLIC_SITE_URL;
  const template = settings.seo?.titleTemplate || `%s | ${settings.title}`;
  return { settings, siteUrl, template };
}

/** Site-wide defaults for the public root layout: metadataBase, title default and template, description. */
export async function buildRootMetadata(deps: MetadataDeps = {}): Promise<Metadata> {
  const { settings, siteUrl, template } = await resolve(deps);
  const indexingDisabled = settings.seo?.indexingEnabled === false;
  const siteTitle = settings.seo?.metaTitle || settings.title;
  const avatarUrl = await (deps.getAvatarUrl ?? defaultAvatarUrl)();
  return {
    metadataBase: new URL(siteUrl),
    // The profile picture is the favicon; without one the file-based favicon.ico stays.
    ...(avatarUrl ? { icons: { icon: avatarUrl, apple: avatarUrl } } : {}),
    title: { default: siteTitle, template },
    ...(settings.description ? { description: settings.description } : {}),
    ...(indexingDisabled ? { robots: { index: false, follow: false } } : {}),
  };
}

/**
 * Page metadata (`SEO-001, SEO-002, SET-038, SEO-028`) from the cached site settings.
 * Cached reads only, so a page using it keeps its static shell.
 */
export async function buildMetadata(
  input: MetadataInput,
  deps: MetadataDeps = {},
): Promise<Metadata> {
  const { settings, siteUrl, template } = await resolve(deps);
  const baseTitle = settings.seo?.metaTitle || settings.title;
  const title = input.title ? template.replace("%s", input.title) : baseTitle;
  const description = input.description || settings.description || undefined;
  const url = canonicalUrl(input.path, siteUrl);
  const resolvedImage = input.image ?? configuredOgUrl(settings);
  const canonicalEnabled = settings.seo?.canonicalEnabled !== false;
  const indexingDisabled = settings.seo?.indexingEnabled === false;
  const text = { title, ...(description ? { description } : {}) };
  return {
    metadataBase: new URL(siteUrl),
    title: { absolute: title, template },
    ...(description ? { description } : {}),
    ...(canonicalEnabled ? { alternates: { canonical: url } } : {}),
    ...(indexingDisabled ? { robots: { index: false, follow: false } } : {}),
    openGraph: {
      type: input.type ?? "website",
      url,
      siteName: settings.title,
      ...text,
      ...(resolvedImage ? { images: [{ url: resolvedImage }] } : {}),
    },
    twitter: {
      card: "summary_large_image",
      ...text,
      ...(resolvedImage ? { images: [resolvedImage] } : {}),
    },
  };
}
