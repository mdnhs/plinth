import type { Metadata } from "next";
import { buildMetadata } from "@/features/seo";
import { toPlainText } from "@/shared/lib/rich-text/plain-text";
import { PAGE_PATHS, type ContentPageKey, type PublicPage } from "../schemas/pages";
import { buildNotFoundMetadata } from "./not-found-metadata";

/** The length of the body excerpt used as the description fallback (RTE-022). */
const DESCRIPTION_MAX = 160;

/**
 * The head of `/about`, `/privacy` and `/terms` (PGS-083, PGS-093, OD-220): title = the meta title or the page title
 * (through the site's title template), description = the meta description, else the intro, else the body's plain-text
 * excerpt (RTE-022, 160), canonical the page path, `noindex` while "In Google" is off; the OG image is the site default.
 * A page that is not public gets the 404 head (the proxy answers 404 first, PGS-072).
 */
export async function buildPageMetadata(
  key: ContentPageKey,
  page: PublicPage | null,
): Promise<Metadata> {
  if (!page) return buildNotFoundMetadata();
  const title = page.seo.metaTitle?.trim() || page.title;
  const description =
    page.seo.metaDescription?.trim() ||
    page.intro.trim() ||
    (page.body ? toPlainText(page.body, DESCRIPTION_MAX) : "") ||
    undefined;
  const metadata = await buildMetadata({ path: PAGE_PATHS[key], title, description });
  // The site-wide "indexing off" robots tag already says noindex; otherwise "In Google" off adds it for this page.
  if (page.seo.indexed || metadata.robots) return metadata;
  return { ...metadata, robots: { index: false, follow: true } };
}
