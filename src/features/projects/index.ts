import { registerUploadKeyReferenceSource } from "@/features/storage";
import { projectReferencesUploadKey } from "./server/key-references";
import { registerProjectHooks } from "./server/registrations";

// PRJ-013: Experience, profile and settings cleanups never delete a key a project holds.
registerUploadKeyReferenceSource("projects", projectReferencesUploadKey);
// Sitemap, SEO rule, Sections summary, admin nav count, hero proof stat, Overview (PRJ-077..PRJ-081).
registerProjectHooks();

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
  readProjectEditorContext,
  reorderProjects,
  saveProjectDraft,
  unpublishProject,
  type BulkItemResult,
  type ProjectEditorContext,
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
export { toProjectCardData, type ProjectCardData } from "./lib/card";
export { projectJsonLd, type ProjectJsonLdInput } from "./lib/json-ld";
export { ProjectsSection, type ProjectsSectionProps } from "./components/public/projects-section";
export { ProjectsPageHeader } from "./components/public/projects-page-header";
export {
  ProjectFilter,
  ProjectFilterView,
  ProjectListGrid,
} from "./components/public/project-filter";
export { ProjectDetail, type ProjectDetailProps } from "./components/public/project-detail";
export { stackSummary } from "./components/public/project-meta";
export { ProjectsGridSkeleton } from "./components/public/projects-skeleton";
export {
  adminProjectRoutes,
  PROJECTS_MAX_BODY_BYTES,
  PUBLIC_PROJECTS_CACHE_CONTROL,
  publicProjectRoutes,
  type ProjectDeps,
} from "./api/project-routes";
export {
  featuredCaseStudiesStat,
  PROJECTS_HERO_STAT_ORDER,
  projectsSitemapEntries,
  projectsSummaryText,
  registerProjectHooks,
  type ProjectHookDeps,
} from "./server/registrations";
export { PROJECTS_META_DESCRIPTION_RULE_ID, projectsMetaDescriptionRule } from "./server/seo-rules";
export { projectsOverviewSource, type ProjectsOverviewDeps } from "./server/overview";
export {
  getProjectDetail,
  getProjectDetailSlugs,
  getHomeProjects,
  getProjectsListView,
  projectListPayload,
  projectsListView,
  resolveProjectDetail,
  resolveProjectSlug,
  toProjectPayload,
  type ProjectDetailView,
  type ProjectPayload,
  type ProjectSlugView,
  type ProjectsListView,
} from "./server/public-view";
export {
  projectRouteDecision,
  readProjectRouteStatus,
  type ProjectRouteDecision,
} from "./server/route-status";
