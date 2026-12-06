import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireOwner, type Auth } from "@/features/auth";
import { getStorage, InvalidMediaError, type StorageDriver } from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import { apiError, errorHandler, validate, type AppEnv } from "@/server/middleware";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { RateLimitResult } from "@/server/rate-limit/postgres";
import { limitMediaProcess } from "@/server/rate-limit/upload";
import {
  experienceCreateSchema,
  experienceDraftInputSchema,
  experienceMediaProcessInputSchema,
  experienceOrderInputSchema,
  experiencePublishInputSchema,
  experienceSlugSchema,
  experienceVersionInputSchema,
  type PublicExperience,
} from "../schemas/experience";
import {
  ExperienceNotFoundError,
  ExperienceValidationError,
  SlugTakenError,
} from "../server/errors";
import { processExperienceMedia } from "../server/media";
import { isExperienceUploadKeyReferenced } from "../server/queries";
import {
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
} from "../server/service";

export const PUBLIC_EXPERIENCE_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

/**
 * JSON bodies that carry rich text are capped at 1 MB (413 `payload_too_large`). The rich text limits (20,000
 * characters, 5,000 nodes) fit well under it; the cap stops a huge body before it is parsed. Without a
 * Content-Length the body is counted while it streams.
 */
export const EXPERIENCE_MAX_BODY_BYTES = 1024 * 1024;

export type ExperienceDeps = {
  db?: () => Db;
  /** Public list read (default: the cached `getPublishedExperience`). */
  getPublished?: () => Promise<PublicExperience[]>;
  /** Public detail read (default: the cached `getPublishedExperienceBySlug`). */
  getPublishedBySlug?: (slug: string) => Promise<PublicExperience | { redirectTo: string } | null>;
  getStorage?: () => Promise<StorageDriver>;
  /** Whether an upload key is stored anywhere (never deleted by media processing or role deletion). */
  isReferenced?: (key: string) => Promise<boolean>;
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: EXPERIENCE_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

const uuid = z.uuid();

/** Unknown ids answer 404 `not_found` (EXP-020); a malformed id is unknown too, so it never reaches the database. */
const knownIdShape: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!uuid.safeParse(c.req.param("id")).success)
    return apiError(c, 404, "not_found", "Role not found");
  await next();
};

/** Maps the experience service errors to the API answers (EXP-006, EXP-007, EXP-010, EXP-020). */
function experienceErrors(error: Error, c: Parameters<typeof errorHandler>[1]) {
  if (error instanceof ExperienceNotFoundError)
    return apiError(c, 404, "not_found", "Role not found");
  if (error instanceof SlugTakenError) return apiError(c, 409, "slug_taken", error.message);
  if (error instanceof ExperienceValidationError) {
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
  return errorHandler(error, c);
}

/**
 * The public API follows the page visibility rules (EXP-069, EXP-088): the list leaves out roles hidden from the
 * homepage, and a role whose details page is off is listed without its details text and gallery.
 */
function publicListItem(role: PublicExperience): PublicExperience {
  if (role.showDetailsLink) return role;
  return { ...role, details: structuredClone(EMPTY_RICH_TEXT), detailsText: "", gallery: [] };
}

/**
 * `GET /api/experience` and `GET /api/experience/:slug` (EXP-021, EXP-088): published public fields only,
 * CDN-cacheable; an unknown, unpublished or details-off slug is a 404 that is not cached; an old slug answers 308 to
 * the current one (EXP-007).
 */
export function publicExperienceRoutes(deps: ExperienceDeps = {}) {
  const readList = deps.getPublished ?? getPublishedExperience;
  const readOne = deps.getPublishedBySlug ?? getPublishedExperienceBySlug;
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const items = (await readList()).filter((role) => role.showOnHomepage).map(publicListItem);
      c.header("Cache-Control", PUBLIC_EXPERIENCE_CACHE_CONTROL);
      return c.json({ items });
    })
    .get("/:slug", async (c) => {
      const slug = c.req.param("slug");
      const found = experienceSlugSchema.safeParse(slug).success ? await readOne(slug) : null;
      if (!found || ("showDetailsLink" in found && !found.showDetailsLink)) {
        c.header("Cache-Control", "no-store");
        return apiError(c, 404, "not_found", "Role not found");
      }
      if ("redirectTo" in found) {
        // A later publish may take the old slug back, so the redirect is never cached.
        c.header("Cache-Control", "no-store");
        return c.redirect(`/api/experience/${encodeURIComponent(found.redirectTo)}`, 308);
      }
      c.header("Cache-Control", PUBLIC_EXPERIENCE_CACHE_CONTROL);
      return c.json(found);
    });
}

/** `/api/admin/experience` (EXP-020): every route is guarded by `requireOwner` (origin-checked on writes). */
export function adminExperienceRoutes(resolveAuth: () => Auth, deps: ExperienceDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const service = () => ({ db: resolveDb() });
  const resolveStorage = () => (deps.getStorage ? deps.getStorage() : getStorage());
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isExperienceUploadKeyReferenced(resolveDb(), key));
  const limitProcess =
    deps.rateLimit ?? ((id: string) => limitMediaProcess(id, { db: resolveDb() }));
  // Writes that can drop media remove the objects nothing references any more (EXP-005, EXP-091).
  const withMedia = () => ({ ...service(), getStorage: resolveStorage, isReferenced });
  const owner = requireOwner(resolveAuth);

  return new Hono<AppEnv>()
    .get("/", owner, async (c) => c.json(await readAdminExperienceList(service())))
    .post("/", owner, limitBody, validate("json", experienceCreateSchema), async (c) =>
      c.json(await createExperienceDraft(c.req.valid("json"), service()), 201),
    )
    .put("/order", owner, limitBody, validate("json", experienceOrderInputSchema), async (c) => {
      const { ids, version } = c.req.valid("json");
      return c.json(await reorderExperience(ids, version, service()));
    })
    .post(
      "/media/process",
      owner,
      limitBody,
      validate("json", experienceMediaProcessInputSchema),
      async (c) => {
        const ownerId = c.get("owner")?.id;
        if (!ownerId) throw new Error("requireOwner did not set the owner");
        // Resolve the driver first: unconfigured storage (409) does not use up the budget (EXP-012). Processing has
        // its own bucket, apart from presign (EXP-090).
        const storage = await resolveStorage();
        const limited = await limitProcess(ownerId);
        if (!limited.ok) {
          c.header("Retry-After", String(limited.retryAfterSeconds));
          return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
        }
        return c.json(await processExperienceMedia(c.req.valid("json"), { storage, isReferenced }));
      },
    )
    .get("/:id", owner, knownIdShape, async (c) => {
      const role = await readAdminExperience(c.req.param("id"), service());
      if (!role) return apiError(c, 404, "not_found", "Role not found");
      return c.json(role);
    })
    .delete(
      "/:id",
      owner,
      knownIdShape,
      limitBody,
      validate("json", experienceVersionInputSchema),
      async (c) => {
        await deleteExperience(c.req.param("id"), c.req.valid("json").version, withMedia());
        return c.json({ ok: true });
      },
    )
    .put(
      "/:id/draft",
      owner,
      knownIdShape,
      limitBody,
      validate("json", experienceDraftInputSchema),
      async (c) => {
        const { experience, version } = c.req.valid("json");
        return c.json(
          await saveExperienceDraft(c.req.param("id"), experience, version, withMedia()),
        );
      },
    )
    .post(
      "/:id/publish",
      owner,
      knownIdShape,
      limitBody,
      validate("json", experiencePublishInputSchema),
      async (c) => {
        const { experience, version } = c.req.valid("json");
        return c.json(await publishExperience(c.req.param("id"), experience, version, withMedia()));
      },
    )
    .post(
      "/:id/discard",
      owner,
      knownIdShape,
      limitBody,
      validate("json", experienceVersionInputSchema),
      async (c) =>
        c.json(
          await discardExperienceDraft(c.req.param("id"), c.req.valid("json").version, withMedia()),
        ),
    )
    .post(
      "/:id/unpublish",
      owner,
      knownIdShape,
      limitBody,
      validate("json", experienceVersionInputSchema),
      async (c) =>
        c.json(
          await unpublishExperience(c.req.param("id"), c.req.valid("json").version, service()),
        ),
    )
    .post("/:id/duplicate", owner, knownIdShape, async (c) =>
      c.json(await duplicateExperience(c.req.param("id"), service()), 201),
    )
    .onError(experienceErrors);
}
