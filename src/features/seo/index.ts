export {
  buildMetadata,
  buildRootMetadata,
  canonicalUrl,
  type MetadataInput,
  type SiteText,
} from "./server/metadata";
export {
  registerSitemapSource,
  buildSitemap,
  staticSitemapPaths,
  type SitemapEntry,
  type SitemapSource,
} from "./server/sitemap-registry";
export { buildRobots, type RobotsOptions } from "./server/robots";
export { jsonLd, JsonLd } from "./server/json-ld";
export { defaultOgImage, ogImageSize, ogImageContentType, accentHex } from "./server/og-image";
export {
  registerSeoRule,
  evaluateSeoRules,
  getSeoDashboardData,
  runSeoCheck,
  type SeoDashboardData,
  type SeoPageRow,
  type SeoRuleOutcome,
} from "./server/seo-check";
export { adminSeoRoutes, type SeoDeps } from "./api/seo-routes";
export { SeoDashboard } from "./components/seo-dashboard";
