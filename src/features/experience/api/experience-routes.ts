import { Hono, type MiddlewareHandler } from "hono";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { requireOwner, type Auth } from "@/features/auth";
import { getStorage, InvalidMediaError, type StorageDriver } from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import { apiError, errorHandler, validate, type AppEnv } from "@/server/middleware";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit, type RateLimitResult } from "@/server/rate-limit/postgres";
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
import { ExperienceNotFoundError, ExperienceValidationError, SlugTakenError } from "../server/errors";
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
  /** The extra SVG render budget (EXP-010): spent only when an SVG logo is rasterised. */
  rateLimitSvg?: (ownerId: string) => Promise<RateLimitResult>;
};

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: EXPERIENCE_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

const uuid = z.uuid();

/** Unknown ids answer 404 `not_found` (EXP-020); a malformed id is unknown too, so it never reaches the database. */
const knownIdShape: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!uuid.safeParse(c.req.param("id")).success) return apiError(c, 404, "not_found", "Role not found");
  await next();
};

/** Maps the experience service errors to the API answers (EXP-006, EXP-007, EXP-010, EXP-020). */
function experienceErrors(error: Error, c: Parameters<typeof errorHandler>[1]) {
  if (error instanceof ExperienceNotFoundError) return apiError(c, 404, "not_found", "Role not found");
  if (error instanceof SlugTakenError) return apiError(c, 409, "slug_taken", error.message);
  if (error instanceof ExperienceValidationError) {
    return apiError(c, 400, "validation_failed", "Validation failed", {
      issues: error.issues.map((issue) => ({ path: issue.path.map(String), message: issue.message })),
    });
  }
  if (error instanceof InvalidMediaError) {
    return apiError(c, 400, "invalid_media", error.message, { reason: error.reason });
  }
  return errorHandler(error, c);
}

/**
 * `GET /api/experience` and `GET /api/experience/:slug` (EXP-021): published public fields only, CDN-cacheable;
 * an unknown or unpublished slug is a 404 that is not cached; an old slug answers 308 to the current one (EXP-007).
 */
export function publicExperienceRoutes(deps: ExperienceDeps = {}) {
  const readList = deps.getPublished ?? getPublishedExperience;
  const readOne = deps.getPublishedBySlug ?? getPublishedExperienceBySlug;
  return new Hono<AppEnv>()
    .get("/", async (c) => {
      const items = await readList();
      c.header("Cache-Control", PUBLIC_EXPERIENCE_CACHE_CONTROL);
      return c.json({ items });
    })
    .get("/:slug", async (c) => {
      const slug = c.req.param("slug");
      const found = experienceSlugSchema.safeParse(slug).success ? await readOne(slug) : null;
      if (!found) {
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
  const limitUpload =
    deps.rateLimit ?? ((id: string) => rateLimit("upload", id, budgets.upload));
  const limitSvgRender =
    deps.rateLimitSvg ?? ((id: string) => rateLimit("svgRender", id, budgets.svgRender));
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
        // Resolve the driver first: unconfigured storage (409) does not use up the upload budget (EXP-012).
        const storage = await resolveStorage();
        const limited = await limitUpload(ownerId);
        if (!limited.ok) {
          c.header("Retry-After", String(limited.retryAfterSeconds));
          return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
        }
        const input = c.req.valid("json");
        if (input.key.endsWith(".svg")) {
          const svgLimited = await limitSvgRender(ownerId);
          if (!svgLimited.ok) {
            c.header("Retry-After", String(svgLimited.retryAfterSeconds));
            return apiError(c, 429, "rate_limited", "Too many SVG logos. Try again later or upload a PNG.");
          }
        }
        return c.json(await processExperienceMedia(input, { storage, isReferenced }));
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
        await deleteExperience(c.req.param("id"), c.req.valid("json").version, {
          ...service(),
          getStorage: resolveStorage,
          isReferenced,
        });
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
        return c.json(await saveExperienceDraft(c.req.param("id"), experience, version, service()));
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
        return c.json(await publishExperience(c.req.param("id"), experience, version, service()));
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
          await discardExperienceDraft(c.req.param("id"), c.req.valid("json").version, service()),
        ),
    )
    .post(
      "/:id/unpublish",
      owner,
      knownIdShape,
      limitBody,
      validate("json", experienceVersionInputSchema),
      async (c) =>
        c.json(await unpublishExperience(c.req.param("id"), c.req.valid("json").version, service())),
    )
    .post("/:id/duplicate", owner, knownIdShape, async (c) =>
      c.json(await duplicateExperience(c.req.param("id"), service()), 201),
    )
    .onError(experienceErrors);
}
