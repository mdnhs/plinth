import { registerUploadKeyReferenceSource } from "@/features/storage";
import { techStackReferencesUploadKey } from "./server/key-references";
import { registerTechStackHooks } from "./server/registrations";

// TEC-015: other features' cleanups never delete a logo a technology holds.
registerUploadKeyReferenceSource("tech-stack", techStackReferencesUploadKey);
// Sections summary, admin nav count and Overview (TEC-076, TEC-077). No sitemap source, no SEO rule (OD-184).
registerTechStackHooks();

export {
  PUBLIC_TECH_STACK_CACHE_CONTROL,
  TECH_STACK_MAX_BODY_BYTES,
  adminTechStackRoutes,
  publicTechStackRoutes,
  type TechStackDeps,
} from "./api/tech-stack-routes";
export {
  registerTechStackHooks,
  techStackNavCount,
  techStackSummary,
  type TechStackHookDeps,
} from "./server/registrations";
export {
  registerTechStackOverview,
  techStackOverviewSource,
  type TechStackOverviewDeps,
} from "./server/overview";
export { techStackPayload } from "./server/public-view";
export { getTechStackHome } from "./server/home";
export {
  TechStackSection,
  type TechStackSectionProps,
} from "./components/public/tech-stack-section";
export { TechGroup, type TechGroupProps } from "./components/public/tech-group";
export { TechPill, type TechPillProps } from "./components/public/tech-pill";

export {
  DISPLAY_DEFAULTS,
  SCROLL_SPEED_SECONDS,
  TECH_STACK_LIMITS,
  codePointLength,
  displaySettingsSaveInputSchema,
  displaySettingsSchema,
  groupInputSchema,
  groupSaveInputSchema,
  scrollSpeeds,
  techStackMediaProcessInputSchema,
  techStackOrderInputSchema,
  techStackVersionInputSchema,
  technologyInputSchema,
  technologyLogoVariants,
  technologySaveInputSchema,
  type AdminGroup,
  type AdminTechStack,
  type AdminTechnology,
  type DisplaySettings,
  type GroupInput,
  type PublicTechStack,
  type PublicTechnology,
  type TechStackMediaProcessInput,
  type TechStackScrollSpeed,
  type TechnologyInput,
  type TechnologyLogo,
} from "./schemas/tech-stack";
export {
  createGroup,
  createTechnology,
  deleteGroup,
  deleteTechnology,
  getVisibleTechStack,
  readAdminTechStack,
  readAdminTechnology,
  renameGroup,
  reorderGroups,
  reorderTechnologies,
  saveDisplaySettings,
  saveTechnology,
  type TechStackServiceDeps,
  type TechStackWriteDeps,
} from "./server/service";
export {
  TECH_STACK_LOGO_MAX_BYTES,
  cleanupTechStackMedia,
  processTechStackMedia,
  type TechStackMediaDeps,
  type TechStackMediaKind,
  type TechStackMediaResult,
} from "./server/media";
export {
  readTechnologyKeys,
  techStackReferencesUploadKey,
  technologyKeys,
} from "./server/key-references";
export type { TechStackFailure, TechStackIssue } from "./server/errors";
export { visibleTechStack } from "./lib/visibility";
export {
  countLabel,
  missingLogos,
  missingLogosLine,
  monogramFor,
  monogramSize,
} from "./lib/format";
