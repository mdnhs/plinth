import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireOwner, type Auth } from "@/features/auth";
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
import {
  projectBulkInputSchema,
  projectCreateSchema,
  projectDraftInputSchema,
  projectMediaProcessInputSchema,
  projectOrderInputSchema,
  projectPublishInputSchema,
  projectSlugSchema,
  projectVersionInputSchema,
  type PublicProject,
} from "../schemas/project";
import {
  ProjectNotFoundError,
  ProjectSlugTakenError,
  ProjectValidationError,
} from "../server/errors";
import { processProjectMedia } from "../server/media";
import { projectListPayload, resolveProjectSlug, toProjectPayload } from "../server/public-view";
import {
  bulkProjects,
  createProjectDraft,
  deleteProject,
  discardProjectDraft,
  duplicateProject,
  getPublishedProjectBySlug,
  getPublishedProjects,
  publishProject,
  readAdminProject,
  readAdminProjectList,
  reorderProjects,
  saveProjectDraft,
  unpublishProject,
} from "../server/service";

export const PUBLIC_PROJECTS_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

/**
 * Every admin projects body is capped at 1 MB (413 `payload_too_large`, PRJ-020). The rich text limits (20,000
 * characters, 5,000 nodes) fit well under it; the cap stops a huge body before it is parsed. Without a
 * Content-Length the body is counted while it streams.
 */
export const PROJECTS_MAX_BODY_BYTES = 1024 * 1024;

export type ProjectDeps = {
  db?: () => Db;
  /** Public list read (default: the cached `getPublishedProjects`). */
  getPublished?: () => Promise<PublicProject[]>;
  /** Public detail read (default: the cached `getPublishedProjectBySlug`). */
  getPublishedBySlug?: (slug: string) => Promise<PublicProject | { redirectTo: string } | null>;
  getStorage?: () => Promise<StorageDriver>;
  /** Whether an upload key is stored anywhere (never deleted by media processing or a project write). */
  isReferenced?: (key: string) => Promise<boolean>;
  /** The `mediaProcess` budget (default: the Postgres limiter, 30 per hour per owner; PRJ-012). */
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: PROJECTS_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

const uuid = z.uuid();
const NOT_FOUND = "Project not found";

/** Unknown ids answer 404 `not_found` (PRJ-020); a malformed id is unknown too, so it never reaches the database. */
const knownIdShape: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!uuid.safeParse(c.req.param("id")).success) return apiError(c, 404, "not_found", NOT_FOUND);
  await next();
};

/** Maps the projects service errors to the API answers (PRJ-006, PRJ-008, PRJ-010, PRJ-020). */
function projectErrors(error: Error, c: Parameters<typeof errorHandler>[1]) {
  if (error instanceof ProjectNotFoundError) return apiError(c, 404, "not_found", NOT_FOUND);
  if (error instanceof ProjectSlugTakenError) return apiError(c, 409, "slug_taken", error.message);
  if (error instanceof ProjectValidationError) {
    return apiError(c, 400, "validation_failed", "Validation failed", {
      issues: error.issues.map((issue) => ({
        path: issue.path.map(String),
        message: issue.message,
      })),
    });
  }
  if (error instanceof InvalidMediaError) {
    return apiError(c, 400, "invalid_media", error.message, { reason: error.reason });
  }
  // Version conflicts (409), unconfigured storage (409) and failed revalidations are mapped by the shared handler.
  return errorHandler(error, c);
}

/**
 * `GET /api/projects` and `GET /api/projects/:slug` (PRJ-021, PRJ-022): the public payloads of what the pages show,
 * CDN-cacheable; an unknown, unpublished or case-study-off slug is a 404 that is not cached; an old slug answers 308
 * to the current one (PRJ-008), unless that project's case study is off (404).
 */
export function publicProjectRoutes(deps: ProjectDeps = {}) {
  const readList = deps.getPublished ?? getPublishedProjects;
  const readOne = deps.getPublishedBySlug ?? getPublishedProjectBySlug;
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const items = projectListPayload(await readList());
      c.header("Cache-Control", PUBLIC_PROJECTS_CACHE_CONTROL);
      return c.json({ items });
    })
    .get("/:slug", async (c) => {
      const slug = c.req.param("slug");
      // A malformed slug never reaches the (cached) read, so it cannot fill the cache either.
      const view = projectSlugSchema.safeParse(slug).success
        ? await resolveProjectSlug(slug, readOne)
        : ({ kind: "missing" } as const);
      if (view.kind === "missing") {
        c.header("Cache-Control", "no-store");
        return apiError(c, 404, "not_found", NOT_FOUND);
      }
      if (view.kind === "redirect") {
        // A later publish may take the old slug back, so the redirect is never cached.
        c.header("Cache-Control", "no-store");
        return c.redirect(`/api/projects/${encodeURIComponent(view.to)}`, 308);
      }
      c.header("Cache-Control", PUBLIC_PROJECTS_CACHE_CONTROL);
      return c.json(toProjectPayload(view.project));
    });
}

/**
 * `/api/admin/projects` (PRJ-020, PRJ-023, PRJ-024): every route is guarded by `requireOwner` (a finished second
 * factor; origin-checked on writes), every body is Zod-validated under the 1 MB cap, every write is version-checked.
 */
export function adminProjectRoutes(resolveAuth: () => Auth, deps: ProjectDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const service = () => ({ db: resolveDb() });
  const resolveStorage = () => (deps.getStorage ? deps.getStorage() : getStorage());
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isUploadKeyReferencedAnywhere(resolveDb(), key));
  const limitProcess =
    deps.rateLimit ?? ((id: string) => limitMediaProcess(id, { db: resolveDb() }));
  // Writes that can drop media remove the objects nothing references any more (PRJ-013).
  const withMedia = () => ({ ...service(), getStorage: resolveStorage, isReferenced });
  const owner = requireOwner(resolveAuth);

  return new Hono<AppEnv>()
    .get("/", owner, async (c) => c.json(await readAdminProjectList(service())))
    .post("/", owner, limitBody, validate("json", projectCreateSchema), async (c) =>
      c.json(await createProjectDraft(c.req.valid("json"), service()), 201),
    )
    .put("/order", owner, limitBody, validate("json", projectOrderInputSchema), async (c) => {
      const { ids, version } = c.req.valid("json");
      return c.json(await reorderProjects(ids, version, service()));
    })
    .post("/bulk", owner, limitBody, validate("json", projectBulkInputSchema), async (c) => {
      const { action, items } = c.req.valid("json");
      // 200 with one result per item (PRJ-023); a failing item never fails the batch.
      return c.json(await bulkProjects(action, items, withMedia()));
    })
    .post(
      "/media/process",
      owner,
      limitBody,
      validate("json", projectMediaProcessInputSchema),
      async (c) => {
        const ownerId = c.get("owner")?.id;
        if (!ownerId) throw new Error("requireOwner did not set the owner");
        // Resolve the driver first: unconfigured storage (409) does not use up the budget (PRJ-012). Processing has
        // its own bucket, apart from presign (EXP-090).
        const storage = await resolveStorage();
        const limited = await limitProcess(ownerId);
        if (!limited.ok) {
          c.header("Retry-After", String(limited.retryAfterSeconds));
          return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
        }
        return c.json(await processProjectMedia(c.req.valid("json"), { storage, isReferenced }));
      },
    )
    .get("/:id", owner, knownIdShape, async (c) => {
      const found = await readAdminProject(c.req.param("id"), service());
      if (!found) return apiError(c, 404, "not_found", NOT_FOUND);
      return c.json(found);
    })
    .delete(
      "/:id",
      owner,
      knownIdShape,
      limitBody,
      validate("json", projectVersionInputSchema),
      async (c) => {
        await deleteProject(c.req.param("id"), c.req.valid("json").version, withMedia());
        return c.json({ ok: true });
      },
    )
    .put(
      "/:id/draft",
      owner,
      knownIdShape,
      limitBody,
      validate("json", projectDraftInputSchema),
      async (c) => {
        const { project, version } = c.req.valid("json");
        return c.json(await saveProjectDraft(c.req.param("id"), project, version, withMedia()));
      },
    )
    .post(
      "/:id/publish",
      owner,
      knownIdShape,
      limitBody,
      validate("json", projectPublishInputSchema),
      async (c) => {
        const { project, version } = c.req.valid("json");
        return c.json(await publishProject(c.req.param("id"), project, version, withMedia()));
      },
    )
    .post(
      "/:id/discard",
      owner,
      knownIdShape,
      limitBody,
      validate("json", projectVersionInputSchema),
      async (c) =>
        c.json(
          await discardProjectDraft(c.req.param("id"), c.req.valid("json").version, withMedia()),
        ),
    )
    .post(
      "/:id/unpublish",
      owner,
      knownIdShape,
      limitBody,
      validate("json", projectVersionInputSchema),
      async (c) =>
        c.json(await unpublishProject(c.req.param("id"), c.req.valid("json").version, service())),
    )
    .post("/:id/duplicate", owner, knownIdShape, limitBody, async (c) =>
      c.json(await duplicateProject(c.req.param("id"), service()), 201),
    )
    .onError(projectErrors);
}
