import { isEmptyRichText } from "@/shared/lib/rich-text/normalize";
import type { SitePageKey } from "@/server/db/schema";

/** The fields the visibility rule reads (a stored row, an admin page or a save input). */
export type PageVisibilityInput = {
  key: SitePageKey;
  visible: boolean;
  intro: string;
  body: unknown;
};

/**
 * Whether a page has the text it needs to be shown (PGS-008): Privacy and Terms need a non-empty body, About a
 * non-empty intro or body. The 404 copy always has its drawn defaults.
 */
export function wouldBePublic(page: Omit<PageVisibilityInput, "visible">): boolean {
  if (page.key === "not_found") return true;
  const hasBody = page.body !== null && page.body !== undefined && !isEmptyRichText(page.body);
  if (page.key === "about") return hasBody || page.intro.trim() !== "";
  return hasBody;
}

/**
 * The one visibility rule (PGS-008), used by the cached reads, the routes, the footer links, the sitemap, the SEO
 * rows and the JSON-LD: a page is public while "Show on site" is on and it has its text (`wouldBePublic`). The 404
 * copy is always "public" (it is not a URL). A missing row is not public.
 */
export function isPagePublic(page: PageVisibilityInput | null | undefined): boolean {
  if (!page) return false;
  if (page.key === "not_found") return true;
  return page.visible && wouldBePublic(page);
}
