import { registerUploadKeyReferenceSource } from "@/features/storage";
import { experienceReferencesUploadKey } from "./server/queries";

registerUploadKeyReferenceSource("experience", experienceReferencesUploadKey);

export {
  EXPERIENCE_LIMITS,
  EXPERIENCE_SLUG_PATTERN,
  emptyExperienceEditable,
  employmentTypes,
  experienceCreateSchema,
  experienceDraftInputSchema,
  experienceEditableSchema,
  experienceMediaProcessInputSchema,
  experienceOrderInputSchema,
  experiencePublishableSchema,
  experiencePublishInputSchema,
  experienceSlugSchema,
  experienceVersionInputSchema,
  type AdminExperience,
  type AdminExperienceList,
  type AdminExperienceListItem,
  type ExperienceCreateInput,
  type ExperienceEditable,
  type ExperienceMediaProcessInput,
  type ExperienceStatus,
  type PublicExperience,
  type PublicMediaVariant,
} from "./schemas/experience";
export {
  createExperienceDraft,
  deleteExperience,
  discardExperienceDraft,
  duplicateExperience,
  getPublishedExperience,
  getPublishedExperienceBySlug,
  publishExperience,
  readAdminExperience,
  readAdminExperienceList,
  reorderExperience,
  saveExperienceDraft,
  unpublishExperience,
  type DeleteExperienceDeps,
  type ExperienceServiceDeps,
} from "./server/service";
export {
  readPublishedExperience,
  readPublishedExperienceBySlug,
  isExperienceUploadKeyReferenced,
  experienceReferencesUploadKey,
} from "./server/queries";
export {
  EXPERIENCE_MEDIA_MAX_BYTES,
  EXPERIENCE_SVG_MESSAGES,
  processExperienceMedia,
  type ExperienceMediaDeps,
  type ExperienceMediaKind,
  type ExperienceMediaResult,
} from "./server/media";
export { ExperienceNotFoundError, ExperienceValidationError, SlugTakenError } from "./server/errors";
export { slugFromCompany } from "./server/slug";
export { formatDuration, formatMonth, formatPeriod, inclusiveMonths } from "./lib/period";
