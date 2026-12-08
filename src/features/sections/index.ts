export {
  homepageLayoutUpdateSchema,
  sectionEntrySchema,
  sectionTypes,
  type HomepageLayout,
  type HomepageLayoutUpdate,
  type SectionConfig,
  type SectionSummary,
  type SectionType,
} from "./schemas/sections";
export {
  SECTION_META,
  isInNav,
  listIntroOf,
  navLabelOf,
  navbarSectionsOf,
  type SectionMeta,
} from "./lib/section-meta";
export { readHomepageLayout, defaultHomepageLayout } from "./server/queries";
export {
  getHomepageLayout,
  updateHomepageLayout,
  type SectionsServiceDeps,
} from "./server/service";
export { readSectionSummaries, registerSectionSummary } from "./server/summary-registry";
export {
  getRenderedSections,
  registerSectionPresence,
  type RenderedSection,
  type RenderedSectionsDeps,
  type SectionPresenceProvider,
} from "./server/presence-registry";
export { adminSectionsRoutes, type SectionsDeps } from "./api/sections-routes";
export { SectionsEditor, type SectionsEditorProps } from "./components/sections-editor";
export { MobileSiteSections } from "./components/mobile-site-sections";
export { VersionConflictError } from "@/server/errors";
