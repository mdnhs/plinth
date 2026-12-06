import { registerUploadKeyReferenceSource } from "@/features/storage";
import { experienceReferencesUploadKey } from "./server/queries";
import { registerExperienceHooks } from "./server/registrations";

registerUploadKeyReferenceSource("experience", experienceReferencesUploadKey);
// Sitemap, SEO rule, Sections summary, admin nav count, hero current role (EXP-076..EXP-079).
registerExperienceHooks();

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
  processExperienceMedia,
  type ExperienceMediaDeps,
  type ExperienceMediaKind,
  type ExperienceMediaResult,
} from "./server/media";
export {
  adminExperienceRoutes,
  EXPERIENCE_MAX_BODY_BYTES,
  PUBLIC_EXPERIENCE_CACHE_CONTROL,
  publicExperienceRoutes,
  type ExperienceDeps,
} from "./api/experience-routes";
export {
  ExperienceNotFoundError,
  ExperienceValidationError,
  SlugTakenError,
} from "./server/errors";
export {
  experienceSitemapEntries,
  experienceSummaryText,
  registerExperienceHooks,
  type ExperienceHookDeps,
} from "./server/registrations";
export { experienceGalleryAltRule, EXPERIENCE_GALLERY_ALT_RULE_ID } from "./server/seo-rules";
export { slugFromCompany } from "./server/slug";
export { readExperienceEditorContext } from "./server/editor-context";
export { formatDuration, formatMonth, formatPeriod, inclusiveMonths } from "./lib/period";
export { fetchShareImage } from "./server/share-image";
export {
  getExperienceDetail,
  getExperienceDetailSlugs,
  getExperienceTimeline,
  type ExperienceDetailView,
  type ExperienceTimelineView,
} from "./server/public-view";
export { ExperienceSection } from "./components/public/experience-section";
export { ExperiencePageHeader } from "./components/public/experience-page-header";
export { ExperienceTimeline } from "./components/public/experience-timeline";
export { ExperienceTimelineSkeleton } from "./components/public/experience-skeleton";
export { ExperienceDetail } from "./components/public/experience-detail";
export { HatchRow, PageRow } from "./components/public/page-row";
export {
  experienceRouteDecision,
  readExperienceRouteStatus,
  type ExperienceRouteDecision,
} from "./server/route-status";
