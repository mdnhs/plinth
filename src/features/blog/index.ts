import { registerUploadKeyReferenceSource } from "@/features/storage";
import { blogReferencesUploadKey } from "./server/key-references";

// BLG-015: other features' cleanups never delete a key a post holds (published columns or draft).
registerUploadKeyReferenceSource("blog", blogReferencesUploadKey);

export {
  BLOG_LIMITS,
  BLOG_SLUG_PATTERN,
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
  resolvePostSlug,
  saveDraft,
  schedulePost,
  unpublishPost,
  unschedulePost,
  type BlogServiceDeps,
  type BlogWriteDeps,
  type PostResult,
} from "./server/service";
export { ADMIN_PAGE_SIZE, type PostSlugResolution } from "./server/queries";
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
  formatPostDate,
  formatPostTime,
  paginate,
  publicMeta,
  readingLabel,
  readingMinutes,
  tagSlug,
  type Page,
} from "./lib/format";
export { HOME_POSTS_MAX, MORE_POSTS_MAX, homeSelection, morePosts } from "./lib/selection";
