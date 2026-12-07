import type { SeoPageRow, SeoRuleOutcome, SitemapEntry } from "@/features/seo";
import { effectiveDescription, effectiveTitle, seoStatus } from "../lib/format";
import { isPagePublic } from "../lib/visibility";
import {
  CONTENT_PAGE_KEYS,
  PAGE_PATHS,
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

/** One SEO rule id per content page (PGS-102): one warning row per page in the SEO dashboard. */
export function pagesMetaDescriptionRuleId(key: ContentPageKey): string {
  return `pages-meta-description:${key}`;
}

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
 * included, so the owner can find them). Meter values from `metaTitle ?? title` and `metaDescription ?? intro`. The
 * status is "hidden" while the page is not public, its "In Google" is off or the site-wide indexing is off (as the
 * Home row). Each row carries its editor link and its "In Google" switch endpoint with the page version.
 */
export function pagesSeoRows(
  pages: readonly AdminPage[],
  site: { indexingEnabled: boolean },
): SeoPageRow[] {
  return CONTENT_PAGE_KEYS.flatMap((key) => {
    const page = pages.find((p) => p.key === key);
    if (!page || !page.exists) return [];
    return [
      {
        path: PAGE_PATHS[key],
        label: PAGE_SEO_LABELS[key],
        metaTitle: effectiveTitle(page),
        metaDescription: effectiveDescription(page),
        status: site.indexingEnabled
          ? seoStatus({ ...page, public: isPagePublic(page) })
          : "hidden",
        indexed: page.indexed,
        editHref: `/admin/pages/${key}`,
        indexedSwitch: { href: `/api/admin/pages/${key}/indexed`, version: page.version },
      },
    ];
  });
}

/**
 * PGS-102: one warning per content page. It fails while the page is public, "In Google" is on, the site-wide
 * indexing is on and its effective description (`metaDescription ?? intro`) is empty: "<Page> has no meta
 * description", fixed in that page's editor. A missing page passes.
 */
export function pageMetaDescriptionRule(
  key: ContentPageKey,
  page: AdminPage | undefined,
  site: { indexingEnabled: boolean },
): SeoRuleOutcome {
  const missing = Boolean(
    page &&
    site.indexingEnabled &&
    isPagePublic(page) &&
    page.indexed &&
    effectiveDescription(page) === "",
  );
  return {
    id: pagesMetaDescriptionRuleId(key),
    passed: !missing,
    severity: "warning",
    title: `${PAGE_SEO_LABELS[key]} has no meta description`,
    detail: "Search results show other text from the page instead.",
    fixHref: `/admin/pages/${key}`,
    fixLabel: "Edit page",
  };
}
