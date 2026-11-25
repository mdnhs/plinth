export {
  buildMetadata,
  buildRootMetadata,
  canonicalUrl,
  type MetadataInput,
} from "./server/metadata";
export {
  registerSitemapSource,
  buildSitemap,
  staticSitemapPaths,
  type SitemapEntry,
  type SitemapSource,
} from "./server/sitemap-registry";
export { buildRobots } from "./server/robots";
export { jsonLd, JsonLd } from "./server/json-ld";
export { defaultOgImage, ogImageSize, ogImageContentType, accentHex } from "./server/og-image";
