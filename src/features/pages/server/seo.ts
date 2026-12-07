import type { SeoPageRow, SeoRuleOutcome, SitemapEntry } from "@/features/seo";
import { effectiveDescription, effectiveTitle, seoStatus } from "../lib/format";
import { isPagePublic } from "../lib/visibility";
import {
  CONTENT_PAGE_KEYS,
  PAGE_PATHS,
  isContentPageKey,
  type AdminPage,
  type ContentPageKey,
  type PublicPage,
} from "../schemas/pages";

/** The SEO card and rule names of the pages (PGS-101, the drawn rows `2089:16633`, `2089:16736`). */
export const PAGE_SEO_LABELS: Record<ContentPageKey, string> = {
  about: "About",
  privacy: "Privacy policy",
  terms: "Terms",
};

export const PAGES_META_DESCRIPTION_RULE_ID = "pages-meta-description";

/**
 * The sitemap entries (PGS-100, OD-220): each public page (the cached read applies the visibility rule) that is
 * "In Google", dated by its last content change.
 */
export function pagesSitemapEntries(pages: readonly (PublicPage | null)[]): SitemapEntry[] {
  return pages
    .filter((page): page is PublicPage => page !== null && page.seo.indexed)
    .map((page) => ({
      path: PAGE_PATHS[page.key],
      ...(page.contentUpdatedAt ? { lastModified: new Date(page.contentUpdatedAt) } : {}),
    }));
}

/**
 * The SEO Pages card rows after Home (PGS-101): About, Privacy policy and Terms while each page has a row (hidden pages
 * included, so the owner can find them). Meter values from `metaTitle ?? title` and `metaDescription ?? intro`.
 */
export function pagesSeoRows(pages: readonly AdminPage[]): SeoPageRow[] {
  return CONTENT_PAGE_KEYS.flatMap((key) => {
    const page = pages.find((p) => p.key === key);
    if (!page || !page.exists) return [];
    return [
      {
        path: PAGE_PATHS[key],
        label: PAGE_SEO_LABELS[key],
        metaTitle: effectiveTitle(page),
        metaDescription: effectiveDescription(page),
        status: seoStatus({ ...page, public: isPagePublic(page) }),
        indexed: page.indexed,
      },
    ];
  });
}

/**
 * PGS-102: public, indexed pages whose effective description (`metaDescription ?? intro`) is empty, named in page
 * order ("About has no meta description"); the fix link opens the first one's editor. Severity `warning`.
 */
export function pagesMetaDescriptionRule(pages: readonly AdminPage[]): SeoRuleOutcome {
  const missing = pages.filter(
    (page) =>
      isContentPageKey(page.key) &&
      isPagePublic(page) &&
      page.indexed &&
      effectiveDescription(page) === "",
  );
  const names = missing.map((page) => PAGE_SEO_LABELS[page.key as ContentPageKey]);
  const title =
    names.length === 0
      ? "Every page has a meta description"
      : `${names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`} ${
          names.length === 1 ? "has" : "have"
        } no meta description`;
  return {
    id: PAGES_META_DESCRIPTION_RULE_ID,
    passed: missing.length === 0,
    severity: "warning",
    title,
    detail: "Search results show other text from the page instead.",
    fixHref: missing[0] ? `/admin/pages/${missing[0].key}` : "/admin/pages",
    fixLabel: "Edit page",
  };
}
