import { Hono, type Context, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireOwner, type Auth } from "@/features/auth";
import { adoptSiteTimeZone } from "@/features/site-settings";
import {
  getStorage,
  InvalidMediaError,
  isUploadKeyReferencedAnywhere,
  type StorageDriver,
} from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import { apiError, errorHandler, validate, type AppEnv } from "@/server/middleware";
import type { RateLimitResult } from "@/server/rate-limit/postgres";
import { limitMediaProcess } from "@/server/rate-limit/upload";
import { systemClock } from "../lib/clock";
import {
  adminListQuerySchema,
  postDraftInputSchema,
  postMediaProcessInputSchema,
  postScheduleInputSchema,
  postSlugSchema,
  postVersionInputSchema,
  type PublicPostEntry,
} from "../schemas/post";
import type { BlogFailure } from "../server/errors";
import { processBlogMedia } from "../server/media";
import { blogListPayload, toPublicPost } from "../server/public-view";
import type { PostSlugResolution } from "../server/queries";
import {
  createPost,
  deletePost,
  discardDraft,
  duplicatePost,
  getPublicPosts,
  listTags,
  publishPost,
  readAdminPost,
  readAdminPosts,
  resolvePostSlug,
  saveDraft,
  schedulePost,
  unpublishPost,
  unschedulePost,
} from "../server/service";

export const PUBLIC_BLOG_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

/** Every admin blog body is capped at 1 MB (413 `payload_too_large`, BLG-020), except the draft save. */
export const BLOG_MAX_BODY_BYTES = 1024 * 1024;

/**
 * The draft save carries the whole post. A maximal one (50,000 Bengali characters, three bytes each, spread over
 * the shared 5,000-node cap with marks and links, 100 images with long alt texts) is about 1.4 MB of JSON, so this
 * route takes 2 MB; the node cap and the character limit still bound what is stored (BLG-009).
 */
export const BLOG_DRAFT_MAX_BODY_BYTES = 2 * 1024 * 1024;

export type BlogDeps = {
  db?: () => Db;
  /** The clock of the admin writes and reads (default: the system clock; BLG-006, BLG-008). */
  now?: () => Date;
  /** Public list read (default: the cached `getPublicPosts`, which applies the visibility rule). */
  getPublished?: () => Promise<PublicPostEntry[]>;
  /** Public slug read (default: the cached `resolvePostSlug`). */
  resolveSlug?: (slug: string) => Promise<PostSlugResolution>;
  getStorage?: () => Promise<StorageDriver>;
  /** Whether an upload key is stored anywhere (never deleted by media processing or a post write). */
  isReferenced?: (key: string) => Promise<boolean>;
  /** The `mediaProcess` budget (default: the Postgres limiter, 30 per hour per owner, shared; BLG-014). */
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

const tooLarge = (c: Context<AppEnv>) =>
  apiError(c, 413, "payload_too_large", "The request is too large.");

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: BLOG_MAX_BODY_BYTES,
  onError: tooLarge,
});
const limitDraftBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: BLOG_DRAFT_MAX_BODY_BYTES,
  onError: tooLarge,
});

const uuid = z.uuid();
const NOT_FOUND = "Post not found";

/** Unknown ids answer 404 `not_found` (BLG-020); a malformed id is unknown too, so it never reaches the database. */
const knownIdShape: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!uuid.safeParse(c.req.param("id")).success) return apiError(c, 404, "not_found", NOT_FOUND);
  await next();
};

/** The API answer of a service failure (BLG-004..BLG-007, BLG-020): nothing was written. */
function failure(c: Context<AppEnv>, result: BlogFailure) {
  switch (result.code) {
    case "validation_failed":
      return apiError(c, 400, "validation_failed", "Validation failed", {
        issues: result.issues.map((issue) => ({
          path: issue.path.map(String),
          message: issue.message,
        })),
      });
    case "not_found":
      return apiError(c, 404, "not_found", NOT_FOUND);
    case "version_conflict":
      return apiError(
        c,
        409,
        "version_conflict",
        "This was changed elsewhere. Reload and try again.",
      );
    case "slug_taken":
      return apiError(c, 409, "slug_taken", result.issues[0]?.message ?? "This slug is taken", {
        issues: result.issues.map((issue) => ({
          path: issue.path.map(String),
          message: issue.message,
        })),
      });
    case "already_published":
      return apiError(c, 409, "already_published", "This post is already on the site.");
  }
}

/** Maps errors thrown by media processing; version conflicts, unconfigured storage and the rest go to the shared handler. */
function blogErrors(error: Error, c: Context<AppEnv>) {
  if (error instanceof InvalidMediaError) {
    return apiError(c, 400, "invalid_media", error.message, { reason: error.reason });
  }
  return errorHandler(error, c);
}

/**
 * `GET /api/blog` and `GET /api/blog/:slug` (BLG-021): the public payloads of what the pages show, CDN-cacheable.
 * Public means the visibility rule of the cached reads (BLG-008); an unknown, draft or not-yet-due slug is a 404 that
 * is not cached; an old slug answers 308 to the current one (BLG-010), not cached either.
 */
export function publicBlogRoutes(deps: BlogDeps = {}) {
  const readList = deps.getPublished ?? getPublicPosts;
  const readSlug = deps.resolveSlug ?? resolvePostSlug;
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const payload = blogListPayload(await readList(), {
        tag: c.req.query("tag") ?? null,
        page: c.req.query("page") ?? null,
      });
      c.header("Cache-Control", PUBLIC_BLOG_CACHE_CONTROL);
      return c.json(payload);
    })
    .get("/:slug", async (c) => {
      const slug = c.req.param("slug");
      // A malformed slug never reaches the (cached) read, so it cannot fill the cache either.
      const view: PostSlugResolution = postSlugSchema.safeParse(slug).success
        ? await readSlug(slug)
        : { status: "missing" };
      if (view.status === "missing") {
        c.header("Cache-Control", "no-store");
        return apiError(c, 404, "not_found", NOT_FOUND);
      }
      if (view.status === "redirect") {
        // A later write may take the old slug back, so the redirect is never cached.
        c.header("Cache-Control", "no-store");
        return c.redirect(`/api/blog/${encodeURIComponent(view.slug)}`, 308);
      }
      c.header("Cache-Control", PUBLIC_BLOG_CACHE_CONTROL);
      return c.json(toPublicPost(view.post));
    });
}

/**
 * `/api/admin/blog` (BLG-020): every route is guarded by `requireOwner` (a finished second factor; origin-checked
 * on writes), every body is Zod-validated under the size cap, every write is version-checked (409, nothing written).
 */
export function adminBlogRoutes(resolveAuth: () => Auth, deps: BlogDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const now = deps.now ?? systemClock;
  const service = () => ({ db: resolveDb() });
  const resolveStorage = () => (deps.getStorage ? deps.getStorage() : getStorage());
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isUploadKeyReferencedAnywhere(resolveDb(), key));
  const limitProcess =
    deps.rateLimit ?? ((id: string) => limitMediaProcess(id, { db: resolveDb() }));
  // Writes that can drop media remove the objects nothing references any more (BLG-015).
  const withMedia = () => ({ ...service(), getStorage: resolveStorage, isReferenced });
  const owner = requireOwner(resolveAuth);

  return (
    new Hono<AppEnv>()
      .get("/", owner, validate("query", adminListQuerySchema), async (c) => {
        // The list promotes due scheduled posts first (BLG-006, BLG-035).
        const { tab, q, cursor } = c.req.valid("query");
        return c.json(await readAdminPosts({ tab, q, cursor }, now(), service()));
      })
      .post("/", owner, limitBody, validate("json", z.strictObject({})), async (c) => {
        const result = await createPost(service());
        if (!result.ok) return failure(c, result);
        return c.json({ post: result.post }, 201);
      })
      // Static paths before `/:id`, so they are never read as an id.
      .get("/tags", owner, async (c) => c.json({ tags: await listTags(service()) }))
      .post(
        "/media/process",
        owner,
        limitBody,
        validate("json", postMediaProcessInputSchema),
        async (c) => {
          const ownerId = c.get("owner")?.id;
          if (!ownerId) throw new Error("requireOwner did not set the owner");
          // Resolve the driver first: unconfigured storage (409) does not use up the budget (BLG-014).
          const storage = await resolveStorage();
          const limited = await limitProcess(ownerId);
          if (!limited.ok) {
            c.header("Retry-After", String(limited.retryAfterSeconds));
            return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
          }
          return c.json(
            await processBlogMedia(c.req.valid("json"), {
              storage,
              isReferenced,
              db: resolveDb(),
            }),
          );
        },
      )
      .get("/:id", owner, knownIdShape, async (c) => {
        const post = await readAdminPost(c.req.param("id"), now(), service());
        if (!post) return apiError(c, 404, "not_found", NOT_FOUND);
        return c.json({ post });
      })
      .delete(
        "/:id",
        owner,
        knownIdShape,
        limitBody,
        validate("json", postVersionInputSchema),
        async (c) => {
          const { version } = c.req.valid("json");
          const result = await deletePost(c.req.param("id"), version, now(), withMedia());
          if (!result.ok) return failure(c, result);
          return c.json({ ok: true });
        },
      )
      .put(
        "/:id/draft",
        owner,
        knownIdShape,
        limitDraftBody,
        validate("json", postDraftInputSchema),
        async (c) => {
          const { post, version, timeZone } = c.req.valid("json");
          const result = await saveDraft(c.req.param("id"), post, version, now(), withMedia());
          if (!result.ok) return failure(c, result);
          if (timeZone) {
            // The first save sets the site time zone (OD-189); it never fails the saved draft.
            await adoptSiteTimeZone(timeZone, service()).catch((error: unknown) => {
              console.error("blog draft save: site time zone not stored", error);
            });
          }
          return c.json({ post: result.post });
        },
      )
      .post(
        "/:id/publish",
        owner,
        knownIdShape,
        limitBody,
        validate("json", postVersionInputSchema),
        async (c) => {
          const { version } = c.req.valid("json");
          const result = await publishPost(c.req.param("id"), version, now(), withMedia());
          if (!result.ok) return failure(c, result);
          return c.json({ post: result.post });
        },
      )
      .post(
        "/:id/schedule",
        owner,
        knownIdShape,
        limitBody,
        validate("json", postScheduleInputSchema),
        async (c) => {
          const { version, at } = c.req.valid("json");
          const result = await schedulePost(
            c.req.param("id"),
            new Date(at),
            version,
            now(),
            withMedia(),
          );
          if (!result.ok) return failure(c, result);
          return c.json({ post: result.post });
        },
      )
      .post(
        "/:id/unschedule",
        owner,
        knownIdShape,
        limitBody,
        validate("json", postVersionInputSchema),
        async (c) => {
          const { version } = c.req.valid("json");
          const result = await unschedulePost(c.req.param("id"), version, now(), service());
          if (!result.ok) return failure(c, result);
          return c.json({ post: result.post });
        },
      )
      .post(
        "/:id/discard",
        owner,
        knownIdShape,
        limitBody,
        validate("json", postVersionInputSchema),
        async (c) => {
          const { version } = c.req.valid("json");
          const result = await discardDraft(c.req.param("id"), version, withMedia());
          if (!result.ok) return failure(c, result);
          return c.json({ post: result.post });
        },
      )
      .post(
        "/:id/unpublish",
        owner,
        knownIdShape,
        limitBody,
        validate("json", postVersionInputSchema),
        async (c) => {
          const { version } = c.req.valid("json");
          const result = await unpublishPost(c.req.param("id"), version, now(), service());
          if (!result.ok) return failure(c, result);
          return c.json({ post: result.post });
        },
      )
      .post(
        "/:id/duplicate",
        owner,
        knownIdShape,
        limitBody,
        validate("json", postVersionInputSchema),
        async (c) => {
          const { version } = c.req.valid("json");
          const result = await duplicatePost(c.req.param("id"), version, service());
          if (!result.ok) return failure(c, result);
          return c.json({ post: result.post }, 201);
        },
      )
      .onError(blogErrors)
  );
}
