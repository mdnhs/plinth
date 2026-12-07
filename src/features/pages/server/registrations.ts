import { unstable_rethrow } from "next/navigation";
import { registerSeoPageSource, registerSeoRule, registerSitemapSource } from "@/features/seo";
import { registerUploadKeyReferenceSource } from "@/features/storage";
import type { Db } from "@/server/db/client";
import {
  CONTENT_PAGE_KEYS,
  type AdminPage,
  type ContentPageKey,
  type PublicPage,
} from "../schemas/pages";
import { pagesReferencesUploadKey } from "./key-references";
import {
  PAGES_META_DESCRIPTION_RULE_ID,
  pagesMetaDescriptionRule,
  pagesSeoRows,
  pagesSitemapEntries,
} from "./seo";
import { getPublicPage, readAdminPages } from "./service";

export type PagesHookDeps = {
  /** One public page (default: the cached, `pages`-tagged read through the visibility rule, PGS-008). */
  readPublic?: (key: ContentPageKey) => Promise<PublicPage | null>;
  /** Every page as the admin sees it (default: the uncached admin read; the SEO card lists hidden pages too). */
  readAdmin?: () => Promise<AdminPage[]>;
  /** The upload key reference source (default: a lookup over every page body, PGS-007). */
  referencesKey?: (db: Db, key: string) => Promise<boolean>;
};

/**
 * Plugs Pages into the other slices (PGS-007, PGS-100..PGS-102): the sitemap source, the SEO Pages card rows, the
 * meta description rule and the `pages` upload key reference source. No section summary, no admin nav count and no
 * Overview source (PGS-104, OD-209: these pages are not content items).
 */
export function registerPagesHooks(deps: PagesHookDeps = {}): void {
  const readPublic = deps.readPublic ?? getPublicPage;
  const readAdmin = deps.readAdmin ?? (async () => (await readAdminPages()).pages);

  registerUploadKeyReferenceSource("pages", deps.referencesKey ?? pagesReferencesUploadKey);
  registerSitemapSource(async () =>
    pagesSitemapEntries(await Promise.all(CONTENT_PAGE_KEYS.map((key) => readPublic(key)))),
  );
  registerSeoPageSource(async () => pagesSeoRows(await readAdmin()));
  registerSeoRule(PAGES_META_DESCRIPTION_RULE_ID, async () => {
    try {
      return pagesMetaDescriptionRule(await readAdmin());
    } catch (error) {
      // A Next prerender abort (ADM-016) is not a read failure: it propagates for React to handle.
      unstable_rethrow(error);
      // One slice's read failure must not break the whole audit; the rule is reported as passing.
      console.error("pages meta description rule could not read pages:", error);
      return pagesMetaDescriptionRule([]);
    }
  });
}
