import { registerUploadKeyReferenceSource } from "@/features/storage";
import { projectReferencesUploadKey } from "./server/key-references";

// PRJ-013: Experience, profile and settings cleanups never delete a key a project holds.
registerUploadKeyReferenceSource("projects", projectReferencesUploadKey);

export {
  PROJECT_LIMITS,
  PROJECT_SLUG_PATTERN,
  emptyProjectEditable,
  maxProjectYear,
  projectBlockingIssues,
  projectBulkActions,
  projectBulkInputSchema,
  projectCreateSchema,
  projectDraftInputSchema,
  projectEditableSchema,
  projectMediaProcessInputSchema,
  projectOrderInputSchema,
  projectPublishableSchema,
  projectPublishInputSchema,
  projectSlugSchema,
  projectVersionInputSchema,
  type AdminProject,
  type AdminProjectList,
  type AdminProjectListItem,
  type ProjectBulkAction,
  type ProjectCreateInput,
  type ProjectEditable,
  type ProjectMediaProcessInput,
  type ProjectStatus,
  type PublicMediaVariant,
  type PublicProject,
} from "./schemas/project";
export {
  bulkProjects,
  createProjectDraft,
  deleteProject,
  discardProjectDraft,
  duplicateProject,
  getPublishedProjectBySlug,
  getPublishedProjects,
  getStackSuggestions,
  publishProject,
  readAdminProject,
  readAdminProjectList,
  reorderProjects,
  saveProjectDraft,
  unpublishProject,
  type BulkItemResult,
  type ProjectServiceDeps,
  type ProjectWriteDeps,
} from "./server/service";
export {
  PROJECT_COVER_MIN_WIDTH,
  PROJECT_MEDIA_MAX_BYTES,
  cleanupProjectMedia,
  processProjectMedia,
  type ProjectMediaDeps,
  type ProjectMediaKind,
  type ProjectMediaResult,
} from "./server/media";
export {
  projectReferencesUploadKey,
  projectSnapshotKeys,
  readProjectKeys,
} from "./server/key-references";
export { readPublishedProjectBySlug, readPublishedProjects } from "./server/queries";
export {
  ProjectNotFoundError,
  ProjectSlugTakenError,
  ProjectValidationError,
} from "./server/errors";
export { slugFromName } from "./server/slug";
export {
  HOME_PROJECTS_MAX,
  hasCaseStudy,
  homeProjects,
  listedProjects,
  nextProject,
  projectCategories,
  type ProjectCategory,
} from "./lib/visibility";
export { categorySlug, projectHost, projectMeta } from "./lib/format";
