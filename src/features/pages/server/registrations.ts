import { unstable_rethrow } from "next/navigation";
import { registerSeoPageSource, registerSeoRule, registerSitemapSource } from "@/features/seo";
import { registerUploadKeyReferenceSource } from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import {
  CONTENT_PAGE_KEYS,
  type AdminPage,
  type ContentPageKey,
  type PublicPage,
} from "../schemas/pages";
import { pagesReferencesUploadKey } from "./key-references";
import { readAdminPageList } from "./queries";
import {
  pageMetaDescriptionRule,
  pagesMetaDescriptionRuleId,
  pagesSeoRows,
  pagesSitemapEntries,
} from "./seo";
import { getPublicPage } from "./service";

export type PagesHookDeps = {
  /** One public page (default: the cached, `pages`-tagged read through the visibility rule, PGS-008). */
  readPublic?: (key: ContentPageKey) => Promise<PublicPage | null>;
  /** Every page as the admin sees it (default: the uncached page rows; the SEO card lists hidden pages too). */
  readAdmin?: () => Promise<AdminPage[]>;
  /** The upload key reference source (default: a lookup over every page body, PGS-007). */
  referencesKey?: (db: Db, key: string) => Promise<boolean>;
};

/**
 * Plugs Pages into the other slices (PGS-007, PGS-100..PGS-102): the sitemap source, the SEO Pages card rows, one
 * meta description rule per page and the `pages` upload key reference source. No section summary, no admin nav count and no
 * Overview source (PGS-104, OD-209: these pages are not content items).
 */
export function registerPagesHooks(deps: PagesHookDeps = {}): void {
  const readPublic = deps.readPublic ?? getPublicPage;
  // The page rows only (no profile, settings or storage reads): the SEO card and rules need nothing else.
  const readAdmin = deps.readAdmin ?? (() => readAdminPageList(getDb()));

  registerUploadKeyReferenceSource("pages", deps.referencesKey ?? pagesReferencesUploadKey);
  registerSitemapSource(async () =>
    pagesSitemapEntries(await Promise.all(CONTENT_PAGE_KEYS.map((key) => readPublic(key)))),
  );
  registerSeoPageSource(async (settings) =>
    pagesSeoRows(await readAdmin(), { indexingEnabled: settings.seo.indexingEnabled }),
  );
  // One rule per page, so the dashboard lists one warning row per page with its own fix link (PGS-102).
  for (const key of CONTENT_PAGE_KEYS) {
    registerSeoRule(pagesMetaDescriptionRuleId(key), async (settings) => {
      const site = { indexingEnabled: settings.seo.indexingEnabled };
      try {
        const page = (await readAdmin()).find((p) => p.key === key);
        return pageMetaDescriptionRule(key, page, site);
      } catch (error) {
        // A Next prerender abort (ADM-016) is not a read failure: it propagates for React to handle.
        unstable_rethrow(error);
        // One slice's read failure must not break the whole audit; the rule is reported as passing.
        console.error("pages meta description rule could not read pages:", error);
        return pageMetaDescriptionRule(key, undefined, site);
      }
    });
  }
}
