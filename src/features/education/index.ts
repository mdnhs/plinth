import { registerUploadKeyReferenceSource } from "@/features/storage";
import { educationReferencesUploadKey } from "./server/key-references";

// EDU-013: Experience, Projects, profile and settings cleanups never delete a logo an entry holds.
registerUploadKeyReferenceSource("education", educationReferencesUploadKey);

export {
  EDUCATION_LIMITS,
  codePointLength,
  currentYear,
  educationInputSchema,
  educationLogoVariants,
  educationMediaProcessInputSchema,
  educationTypes,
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
  getVisibleEducation,
  readAdminEducation,
  readAdminEducationList,
  reorderEducation,
  saveEducation,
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
