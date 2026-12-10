import { cacheLife, cacheTag, revalidatePath } from "next/cache";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import { systemClock } from "../lib/clock";
import type { BlogCacheLife } from "../lib/visibility";
import {
  postDraftSchema,
  type AdminPost,
  type AdminPostList,
  type AdminPostListItem,
  type AdminTab,
  type PublicPostDetail,
  type PublicPostEntry,
} from "../schemas/post";
import {
  BlogWriteError,
  notFound,
  validationFailed,
  type BlogFailure,
  type NotFound,
  type ValidationFailed,
} from "./errors";
import { readPostKeys } from "./key-references";
import { cleanupBlogMedia, type BlogMediaDeps } from "./media";
import {
  insertDuplicate,
  insertPost,
  promoteDue,
  readAdminPostList,
  readAdminPostRow,
  readPostItems,
  readStorageMeta,
  readPostSlug,
  readPublicHeads,
  readPublicPosts,
  readTags,
  removePost,
  writeDiscard,
  writeDraft,
  writePublish,
  writeSchedule,
  writeUnpublish,
  writeUnschedule,
  type PostSlugResolution,
  type PublicPostHead,
} from "./queries";

export type BlogServiceDeps = { db?: Db };

/** Storage for removing objects a write leaves unreferenced (BLG-015). */
export type BlogWriteDeps = BlogServiceDeps & BlogMediaDeps;

const db = (deps: BlogServiceDeps) => deps.db ?? getDb();

export type PostResult = { ok: true; post: AdminPost } | BlogFailure;

/**
 * Revalidates `blog` after `work` committed (read-your-writes before the answer, BLG-005), then the `/blog/[slug]`
 * route as a backstop for the per-post share image (as PRJ-075).
 */
async function commitPublic<T>(work: () => Promise<T>): Promise<T> {
  const result = await commitAndRevalidate([cacheTags.blog], work);
  try {
    revalidatePath("/blog/[slug]", "page");
  } catch (error) {
    // Outside a request (scripts, unit tests) there is no route cache to revalidate.
    console.warn("blog post pages not revalidated", error);
  }
  return result;
}

/** Runs a query write; a `BlogWriteError` (thrown inside its transaction, so nothing was written) becomes the result. */
async function attempt(write: () => Promise<void>): Promise<{ ok: true } | BlogFailure> {
  try {
    await write();
    return { ok: true };
  } catch (error) {
    if (error instanceof BlogWriteError) return error.failure;
    throw error;
  }
}

/** The post after a successful write. */
async function postResult(database: Db, id: string): Promise<PostResult> {
  const post = await readAdminPostRow(database, id);
  return post ? { ok: true, post } : notFound;
}

/**
 * Runs a write on one post; when it succeeded (and, for a public write, after the `blog` revalidation), removes the
 * objects the post held before and no longer holds (BLG-015). Cleanup never fails the write.
 */
async function withMediaCleanup(
  id: string,
  deps: BlogWriteDeps,
  label: string,
  write: () => Promise<{ ok: true } | BlogFailure>,
): Promise<PostResult> {
  const database = db(deps);
  const before = await readPostKeys(database, id).catch(() => new Set<string>());
  const result = await write();
  if (!result.ok) return result;
  if (before.size > 0) {
    try {
      const after = await readPostKeys(database, id);
      await cleanupBlogMedia(before, after, { ...deps, db: database }, label);
    } catch (error) {
      console.error(`blog ${label}: media cleanup skipped`, error);
    }
  }
  return postResult(database, id);
}

/** Sets the time-aware `cacheLife` of a cached read (BLG-008). */
function applyCacheLife(life: BlogCacheLife): void {
  if (life === "max") cacheLife("max");
  else cacheLife(life);
}

/**
 * The public posts in site order (BLG-002, BLG-008), cached and tagged `blog` (and `site-settings`, whose public
 * media URL the cover URLs use). The `cacheLife` follows the next due scheduled time, so a scheduled post appears
 * within about a minute of its time without a write; `"max"` otherwise (refreshed by the tag).
 */
export async function getPublicPosts(): Promise<PublicPostEntry[]> {
  "use cache";
  cacheTag(cacheTags.blog, cacheTags.siteSettings);
  const { posts, life } = await readPublicPosts(getDb(), systemClock());
  applyCacheLife(life);
  return posts;
}

/**
 * A slug resolved at the current time (BLG-010): the live public post, a redirect to the current slug, or missing;
 * cached and tagged like the list, with the same time-aware `cacheLife`.
 */
export async function resolvePostSlug(slug: string): Promise<PostSlugResolution> {
  "use cache";
  cacheTag(cacheTags.blog, cacheTags.siteSettings);
  const { resolution, life } = await readPostSlug(getDb(), slug, systemClock());
  applyCacheLife(life);
  return resolution;
}

/** One public post by its current slug (BLG-002), or null (unknown, old slug, draft, scheduled ahead). */
export async function getPublicPostBySlug(slug: string): Promise<PublicPostDetail | null> {
  const resolution = await resolvePostSlug(slug);
  return resolution.status === "live" ? resolution.post : null;
}

/** Promotes due scheduled posts to `published` (BLG-006); idempotent, no revalidation (nothing public changes). */
export async function promoteDuePosts(
  now: Date = systemClock(),
  deps: BlogServiceDeps = {},
): Promise<{ promoted: string[] }> {
  return { promoted: await promoteDue(db(deps), now) };
}

/** The uncached admin list (BLG-030..BLG-032, BLG-035): promotes due posts first. */
export async function readAdminPosts(
  options: { tab?: AdminTab; q?: string; cursor?: string | null } = {},
  now: Date = systemClock(),
  deps: BlogServiceDeps = {},
): Promise<AdminPostList> {
  return readAdminPostList(db(deps), options, now);
}

/** The uncached editor state of one post (promotes due posts first), or null when the id is unknown. */
export async function readAdminPost(
  id: string,
  now: Date = systemClock(),
  deps: BlogServiceDeps = {},
): Promise<AdminPost | null> {
  const database = db(deps);
  await promoteDue(database, now);
  return readAdminPostRow(database, id);
}

/**
 * Every post as an admin list item (uncached, nothing promoted): the counts, the Sections summary and the Overview
 * classify them with the visibility rule (BLG-077, BLG-080).
 */
export async function readBlogItems(deps: BlogServiceDeps = {}): Promise<AdminPostListItem[]> {
  return readPostItems(db(deps));
}

/** The public posts' ids and titles at `now`, in site order (uncached; the SEO rule, BLG-079). */
export async function readPublicPostHeads(
  now: Date = systemClock(),
  deps: BlogServiceDeps = {},
): Promise<PublicPostHead[]> {
  return readPublicHeads(db(deps), now);
}

/**
 * What the empty editor of `/admin/blog/new` needs (BLG-037, BLG-039): the storage state and the currently pinned
 * post (for "Replaces “<title>” as the pinned post.").
 */
export async function readBlogEditorContext(deps: BlogServiceDeps = {}): Promise<{
  storage: { configured: boolean; publicBaseUrl: string | null };
  pinnedOther: { id: string; title: string } | null;
}> {
  const database = db(deps);
  const [storage, items] = await Promise.all([readStorageMeta(database), readPostItems(database)]);
  const pinned = items.find((item) => item.pinned);
  return { storage, pinnedOther: pinned ? { id: pinned.id, title: pinned.title } : null };
}

/** Tags in use, most used first (BLG-039 suggestions). */
export async function listTags(deps: BlogServiceDeps = {}): Promise<string[]> {
  return readTags(db(deps));
}

/** Create (BLG-003): an empty draft with a placeholder slug; nothing public changes, nothing is revalidated. */
export async function createPost(
  deps: BlogServiceDeps = {},
): Promise<{ ok: true; post: AdminPost } | NotFound> {
  const database = db(deps);
  const id = await insertPost(database);
  const post = await readAdminPostRow(database, id);
  return post ? { ok: true, post } : notFound;
}

/**
 * Save draft (BLG-004): validated (`validation_failed` with field paths), version checked; always saves the draft (a
 * never-published post's taken slug gets the server's suffix) and never revalidates. It deletes no media (BLG-015):
 * objects a draft stops holding stay until a publish, schedule, discard or delete finds them unreferenced.
 */
export async function saveDraft(
  id: string,
  input: unknown,
  version: number,
  now: Date = systemClock(),
  deps: BlogWriteDeps = {},
): Promise<PostResult> {
  const parsed = postDraftSchema.safeParse(input);
  if (!parsed.success) return issuesOf(parsed.error.issues);
  const database = db(deps);
  await promoteDue(database, now);
  // No media cleanup on a draft save (BLG-015 ruling): an undo in the editor can bring a removed image back, so its
  // objects must still exist. Publish, schedule, discard and delete clean up what the post no longer holds.
  const result = await attempt(() => writeDraft(database, id, parsed.data, version, now));
  return result.ok ? postResult(database, id) : result;
}

function issuesOf(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): ValidationFailed {
  return validationFailed(
    issues.map((issue) => ({
      path: issue.path.map((p) => (typeof p === "number" ? p : String(p))),
      message: issue.message,
    })),
  );
}

/**
 * Runs a public-affecting write: on success `blog` is revalidated before the answer; a failure writes and
 * revalidates nothing.
 */
const publicWrite = (write: () => Promise<void>) => async () => {
  const result = await attempt(write);
  if (result.ok) await commitPublic(async () => undefined);
  return result;
};

/** Publish now (BLG-005): blocking checks, backdating, the exclusive pin; revalidates `blog` before answering. */
export async function publishPost(
  id: string,
  version: number,
  now: Date = systemClock(),
  deps: BlogWriteDeps = {},
): Promise<PostResult> {
  const database = db(deps);
  await promoteDue(database, now);
  return withMediaCleanup(
    id,
    deps,
    "publish",
    publicWrite(() => writePublish(database, id, version, now)),
  );
}

/** Schedule (BLG-006): `at` 1 minute..1 year ahead, blocking checks; revalidates `blog` (its `cacheLife`). */
export async function schedulePost(
  id: string,
  at: Date,
  version: number,
  now: Date = systemClock(),
  deps: BlogWriteDeps = {},
): Promise<PostResult> {
  const database = db(deps);
  await promoteDue(database, now);
  return withMediaCleanup(
    id,
    deps,
    "schedule",
    publicWrite(() => writeSchedule(database, id, at, version, now)),
  );
}

/** Unschedule (BLG-006): back to a draft keeping the content; revalidates `blog`. */
export async function unschedulePost(
  id: string,
  version: number,
  now: Date = systemClock(),
  deps: BlogServiceDeps = {},
): Promise<PostResult> {
  const database = db(deps);
  await promoteDue(database, now);
  const result = await publicWrite(() => writeUnschedule(database, id, version, now))();
  return result.ok ? postResult(database, id) : result;
}

/** Discard draft (BLG-007, OD-125): the public content is unchanged (no revalidation); draft-only media are removed. */
export async function discardDraft(
  id: string,
  version: number,
  deps: BlogWriteDeps = {},
): Promise<PostResult> {
  const database = db(deps);
  return withMediaCleanup(id, deps, "discard", () =>
    attempt(() => writeDiscard(database, id, version)),
  );
}

/** Move to drafts (BLG-007): off the site, content kept, pin cleared; revalidates `blog`. */
export async function unpublishPost(
  id: string,
  version: number,
  now: Date = systemClock(),
  deps: BlogServiceDeps = {},
): Promise<PostResult> {
  const database = db(deps);
  await promoteDue(database, now);
  const result = await publicWrite(() => writeUnpublish(database, id, version, now))();
  return result.ok ? postResult(database, id) : result;
}

/** Duplicate (BLG-007): a never-published draft copy; nothing public changes, nothing is revalidated. */
export async function duplicatePost(
  id: string,
  version: number,
  deps: BlogServiceDeps = {},
): Promise<PostResult> {
  const database = db(deps);
  try {
    const copyId = await insertDuplicate(database, id, version);
    return postResult(database, copyId);
  } catch (error) {
    if (error instanceof BlogWriteError) return error.failure;
    throw error;
  }
}

/**
 * Delete (BLG-007): version checked; redirects cascade. A post that was public or scheduled revalidates `blog`; then
 * its objects are removed except keys any feature still references (BLG-015). Cleanup never fails the delete.
 */
export async function deletePost(
  id: string,
  version: number,
  now: Date = systemClock(),
  deps: BlogWriteDeps = {},
): Promise<{ ok: true } | BlogFailure> {
  const database = db(deps);
  let removed: { keys: Set<string>; wasPublic: boolean };
  try {
    removed = await removePost(database, id, version, now);
  } catch (error) {
    if (error instanceof BlogWriteError) return error.failure;
    throw error;
  }
  if (removed.wasPublic) await commitPublic(async () => undefined);
  try {
    await cleanupBlogMedia(removed.keys, new Set(), { ...deps, db: database }, "delete");
  } catch (error) {
    console.error("blog delete: media cleanup skipped", error);
  }
  return { ok: true };
}
