import { registerUploadKeyReferenceSource } from "@/features/storage";
import { educationReferencesUploadKey } from "./server/key-references";
import { registerEducationHooks } from "./server/registrations";

// EDU-013: Experience, Projects, profile and settings cleanups never delete a logo an entry holds.
registerUploadKeyReferenceSource("education", educationReferencesUploadKey);
// Sections summary, admin nav count and Overview (EDU-076, EDU-077). No sitemap source, no SEO rule (OD-166, OD-168).
registerEducationHooks();

export {
  EDUCATION_MAX_BODY_BYTES,
  PUBLIC_EDUCATION_CACHE_CONTROL,
  adminEducationRoutes,
  publicEducationRoutes,
  type EducationDeps,
} from "./api/education-routes";
export {
  educationSummaryText,
  registerEducationHooks,
  type EducationHookDeps,
} from "./server/registrations";
export {
  educationOverviewSource,
  registerEducationOverview,
  type EducationOverviewDeps,
} from "./server/overview";
export {
  educationListPayload,
  toEducationPayload,
  type EducationPayload,
} from "./server/public-view";
export {
  EDUCATION_LIMITS,
  codePointLength,
  currentYear,
  educationInputSchema,
  educationLogoVariants,
  educationMediaProcessInputSchema,
  educationOrderInputSchema,
  educationSaveInputSchema,
  educationTypes,
  educationVersionInputSchema,
  type AdminEducation,
  type AdminEducationList,
  type EducationInput,
  type EducationLogo,
  type EducationMediaProcessInput,
  type EducationType,
  type PublicEducation,
} from "./schemas/education";
export {
  createEducation,
  deleteEducation,
  getEducationHome,
  getVisibleEducation,
  readAdminEducation,
  readAdminEducationList,
  reorderEducation,
  saveEducation,
  type EducationHomeView,
  type EducationServiceDeps,
  type EducationWriteDeps,
} from "./server/service";
export {
  EDUCATION_LOGO_MAX_BYTES,
  cleanupEducationMedia,
  processEducationMedia,
  type EducationMediaDeps,
  type EducationMediaKind,
  type EducationMediaResult,
} from "./server/media";
export {
  educationEntryKeys,
  educationReferencesUploadKey,
  readEducationKeys,
} from "./server/key-references";
export type { EducationFailure, EducationIssue } from "./server/errors";
export { visibleEducation } from "./lib/visibility";
export { adminYears, institutionLine, programLine, yearsBadge } from "./lib/format";
export { educationJsonLd } from "./lib/json-ld";
export {
  EducationSection,
  type EducationSectionProps,
} from "./components/public/education-section";
export { EducationItem, type EducationItemProps } from "./components/public/education-item";
