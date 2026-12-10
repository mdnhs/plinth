import { registerUploadKeyReferenceSource } from "@/features/storage";
import { blogReferencesUploadKey } from "./server/key-references";
import { registerBlogHooks } from "./server/registrations";

// BLG-015: other features' cleanups never delete a key a post holds (published columns or draft).
registerUploadKeyReferenceSource("blog", blogReferencesUploadKey);
// Sections summary, admin nav count, sitemap, SEO title rule and Overview (BLG-077..BLG-080).
registerBlogHooks();

export {
  BLOG_LIMITS,
  BLOG_SLUG_PATTERN,
  adminListQuerySchema,
  blockingIssues,
  bodyImageSources,
  codePointLength,
  emptyPostSnapshot,
  postDraftInputSchema,
  postDraftSchema,
  postMediaProcessInputSchema,
  postScheduleInputSchema,
  postSlugSchema,
  postVersionInputSchema,
  publishChecks,
  tagKey,
  type AdminPost,
  type AdminPostCounts,
  type AdminPostList,
  type AdminPostListItem,
  type AdminTab,
  type PostDraftInput,
  type PostMediaProcessInput,
  type PublicCover,
  type PublicMediaVariant,
  type PublicPost,
  type PublicPostDetail,
  type PublicPostEntry,
  type PublicPostListItem,
  type PublishCheck,
  type PublishCheckId,
} from "./schemas/post";
export {
  createPost,
  deletePost,
  discardDraft,
  duplicatePost,
  getPublicPostBySlug,
  getPublicPosts,
  listTags,
  promoteDuePosts,
  publishPost,
  readAdminPost,
  readAdminPosts,
  readBlogEditorContext,
  readBlogItems,
  readPublicPostHeads,
  resolvePostSlug,
  saveDraft,
  schedulePost,
  unpublishPost,
  unschedulePost,
  type BlogServiceDeps,
  type BlogWriteDeps,
  type PostResult,
} from "./server/service";
export { ADMIN_PAGE_SIZE, type PostSlugResolution, type PublicPostHead } from "./server/queries";
export {
  BLOG_COVER_MIN_WIDTH,
  BLOG_MEDIA_MAX_BYTES,
  cleanupBlogMedia,
  processBlogMedia,
  type BlogMediaDeps,
  type BlogMediaKind,
  type BlogMediaResult,
} from "./server/media";
export {
  blogReferencesUploadKey,
  postRowKeys,
  postSnapshotKeys,
  readPostKeys,
} from "./server/key-references";
export type { BlogFailure, BlogIssue } from "./server/errors";
export { generateSlug } from "./server/slug";
export { systemClock, type Clock } from "./lib/clock";
export {
  BLOG_CACHE_MAX_SECONDS,
  BLOG_CACHE_MIN_SECONDS,
  blogCacheLife,
  effectiveStatus,
  isPublic,
  nextDueAt,
  publicPosts,
  scheduleIssue,
  type BlogCacheLife,
} from "./lib/visibility";
export {
  WORDS_PER_MINUTE,
  adminMeta,
  countWords,
  effectiveMetaTitle,
  formatPostDate,
  formatPostTime,
  paginate,
  publicMeta,
  readingLabel,
  readingMinutes,
  tagSlug,
  type Page,
} from "./lib/format";
export {
  HOME_POSTS_MAX,
  MORE_POSTS_MAX,
  homeSelection,
  morePosts,
  previewMorePosts,
} from "./lib/selection";
export {
  BLOG_LIST_MAX,
  BLOG_PAGE_SIZE,
  blogListView,
  postTags,
  type BlogListView,
  type BlogTag,
} from "./lib/list";
export {
  blogListPayload,
  resolveBodyImages,
  toPublicListItem,
  toPublicPost,
  type BlogListPayload,
} from "./server/public-view";
export {
  BLOG_DRAFT_MAX_BODY_BYTES,
  BLOG_MAX_BODY_BYTES,
  PUBLIC_BLOG_CACHE_CONTROL,
  adminBlogRoutes,
  publicBlogRoutes,
  type BlogDeps,
} from "./api/blog-routes";
export {
  blogContentLine,
  blogCounts,
  blogNavCount,
  blogSitemapEntries,
  blogSummaryText,
  registerBlogHooks,
  type BlogCounts,
  type BlogHookDeps,
} from "./server/registrations";
export { BLOG_TITLE_LENGTH_RULE_ID, blogTitleLengthRule } from "./server/seo";
export { blogOverviewSource, registerBlogOverview, type BlogOverviewDeps } from "./server/overview";
export { PostPreview } from "./components/admin/post-preview";
export { toBlogRow, postHref, type BlogRowData } from "./lib/row";
export {
  getBlogHome,
  getBlogListPage,
  getBlogPostSlugs,
  getBlogPostView,
  getMorePostRows,
  type BlogHomeView,
  type BlogListPageView,
  type BlogPostView,
} from "./server/home";
export {
  blogRouteDecision,
  blogRouteStatus,
  blogRouteTarget,
  type BlogRouteDecision,
} from "./server/route-status";
export {
  blogJsonLd,
  blogPostingJsonLd,
  type BlogJsonLdPerson,
  type BlogJsonLdSite,
} from "./server/json-ld";
export { blogShareCard } from "./server/og";
export { BlogSection, type BlogSectionProps } from "./components/public/blog-section";
export { BlogPageHeader } from "./components/public/blog-page-header";
export { BlogEmptyState } from "./components/public/blog-empty-state";
export { BlogListSkeleton } from "./components/public/blog-skeleton";
export { BlogRows } from "./components/public/blog-rows";
export { PostHeader, type PostAuthor, type PostHeaderData } from "./components/public/post-header";
export { PostBody } from "./components/public/post-body";
export { ShareRow, linkedInShareUrl } from "./components/public/share-row";
export { MorePosts } from "./components/public/more-posts";
// The /blog island: its presentational parts (server-safe, the prerendered fallback) and the island itself, exported
// here as Projects exports its filter (through `client.tsx` the /blog page also listed every admin client component).
// Known cost (BLG-088): every page that imports this barrel lists the island among its client chunks.
export {
  BlogFilterView,
  BlogListContent,
  blogListHref,
  type BlogFilterViewProps,
  type BlogListContentProps,
} from "./components/public/blog-list-view";
export { BlogFilter, BlogList, type BlogListProps } from "./components/public/blog-list";
