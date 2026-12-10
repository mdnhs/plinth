import type { PublicPostEntry } from "../schemas/post";

/** The site the JSON-LD names: its canonical root URL and its title (the `publisher`). */
export type BlogJsonLdSite = { url: string; name: string };
/** The published profile as a Person, or null without one (the `author` is then left out). */
export type BlogJsonLdPerson = { name: string; url: string } | null;

const postUrl = (site: BlogJsonLdSite, slug: string) =>
  `${site.url.replace(/\/+$/, "")}/blog/${encodeURIComponent(slug)}`;

/**
 * The `BlogPosting` of a post page (BLG-076): headline, description (meta description or excerpt, as the page meta),
 * canonical URL, image (cover, else the share image), the published and modified dates of the published version,
 * word count, tags as keywords, the profile Person and the site as publisher. Empty values are left out. Callers render
 * it only while the "Structured data" switch is on (OD-81) and only for a public post (BLG-008).
 */
export function blogPostingJsonLd(
  post: Pick<
    PublicPostEntry,
    "slug" | "title" | "excerpt" | "publishedAt" | "updatedAt" | "wordCount" | "tags" | "cover"
  > & { metaDescription: string; ogImage: string | null },
  person: BlogJsonLdPerson,
  site: BlogJsonLdSite,
): Record<string, unknown> {
  const url = postUrl(site, post.slug);
  const image = post.cover?.url ?? post.ogImage;
  return {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    headline: post.title,
    description: post.metaDescription || post.excerpt,
    url,
    mainEntityOfPage: url,
    ...(image ? { image } : {}),
    datePublished: post.publishedAt,
    dateModified: post.updatedAt,
    wordCount: post.wordCount,
    ...(post.tags.length > 0 ? { keywords: post.tags.join(", ") } : {}),
    ...(person ? { author: { "@type": "Person", name: person.name, url: person.url } } : {}),
    publisher: { "@type": "Organization", name: site.name, url: site.url },
  };
}

/**
 * The `Blog` of `/blog` (BLG-076): named by the page title (the layout entry's title or the section label, OD-104),
 * with `blogPost` references to the posts of page 1 (All).
 */
export function blogJsonLd(
  posts: readonly Pick<PublicPostEntry, "slug" | "title" | "publishedAt">[],
  site: BlogJsonLdSite,
  title: string,
): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "Blog",
    name: title,
    url: `${site.url.replace(/\/+$/, "")}/blog`,
    blogPost: posts.map((post) => ({
      "@type": "BlogPosting",
      headline: post.title,
      url: postUrl(site, post.slug),
      datePublished: post.publishedAt,
    })),
  };
}
