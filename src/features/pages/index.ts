import { registerPagesHooks } from "./server/registrations";

// The `pages` upload key reference source (PGS-007), the sitemap source, the SEO Pages card rows and the meta
// description rule (PGS-100..PGS-102). No section summary, nav count or Overview source (PGS-104).
registerPagesHooks();

export {
  PAGES_MAX_BODY_BYTES,
  PUBLIC_PAGES_CACHE_CONTROL,
  adminPagesRoutes,
  publicFooterRoutes,
  publicPagesRoutes,
  type PagesDeps,
} from "./api/pages-routes";
export { registerPagesHooks, type PagesHookDeps } from "./server/registrations";
export {
  ABOUT_OPTIONS_DEFAULTS,
  CONTENT_PAGE_KEYS,
  NOT_FOUND_DEFAULTS,
  PAGES_LIMITS,
  PAGE_KEYS,
  PAGE_PATHS,
  VISIBLE_WITHOUT_TEXT_MESSAGE,
  bodyImageKeys,
  codePointLength,
  contentPageKeySchema,
  footerInputSchema,
  footerSaveInputSchema,
  isContentPageKey,
  isPageKey,
  pageIndexedInputSchema,
  pageInputSchema,
  pageKeySchema,
  pageSaveInputSchema,
  pagesMediaProcessInputSchema,
  type AboutPageOptions,
  type AdminFooter,
  type AdminPage,
  type AdminPageStatus,
  type AdminPagesOverview,
  type ContentPageInput,
  type ContentPageKey,
  type FooterInput,
  type FooterLink,
  type FooterView,
  type NotFoundCopy,
  type NotFoundPageInput,
  type PageInput,
  type PageKey,
  type PagePayload,
  type PublicPage,
} from "./schemas/pages";
export {
  getFooter,
  getNotFoundCopy,
  getPublicPage,
  readAdminPage,
  readAdminPages,
  readFooterView,
  saveFooter,
  savePage,
  setPageIndexed,
  type FooterReadDeps,
  type PagesServiceDeps,
  type PagesWriteDeps,
} from "./server/service";
export {
  getContactHref,
  registerContactLink,
  type ContactLinkProvider,
} from "./server/contact-link";
export { buildFooterView, type FooterViewInput } from "./server/footer";
export { toPagePayload } from "./server/public-view";
export {
  PAGES_IMAGE_MAX_BYTES,
  cleanupPagesMedia,
  processPagesMedia,
  type PagesMediaDeps,
  type PagesMediaResult,
} from "./server/media";
export { pageKeys, pagesReferencesUploadKey, readPageKeys } from "./server/key-references";
export {
  PAGE_SEO_LABELS,
  pageMetaDescriptionRule,
  pagesMetaDescriptionRuleId,
  pagesSeoRows,
  pagesSitemapEntries,
} from "./server/seo";
export type { PagesFailure, PagesIssue } from "./server/errors";
export { isPagePublic, wouldBePublic, type PageVisibilityInput } from "./lib/visibility";
export {
  copyrightLine,
  effectiveDescription,
  effectiveTitle,
  lastUpdatedLabel,
  seoStatus,
  wordmarkLines,
  type PageSeoStatus,
} from "./lib/format";
export { SiteFooter } from "./components/public/site-footer";
export { SiteFooterView } from "./components/public/site-footer-view";
export { NotFoundView } from "./components/public/not-found-view";
export { buildNotFoundMetadata } from "./server/not-found-metadata";
export { PageHeader, PageHeaderDivider } from "./components/public/page-header";
export { PageBody } from "./components/public/page-body";
export { AboutActions } from "./components/public/about-actions";
export { aboutJsonLd, type AboutPerson } from "./server/about-json-ld";
export { buildPageMetadata } from "./server/page-metadata";
