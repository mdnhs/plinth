import { Hono, type Context, type MiddlewareHandler } from "hono";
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
  testimonialInputSchema,
  testimonialMediaProcessInputSchema,
  testimonialOrderInputSchema,
  testimonialSaveInputSchema,
  testimonialVersionInputSchema,
  type PublicTestimonial,
} from "../schemas/testimonials";
import type { TestimonialFailure } from "../server/errors";
import { processTestimonialMedia } from "../server/media";
import { testimonialListPayload } from "../server/public-view";
import {
  createTestimonial,
  deleteTestimonial,
  getVisibleTestimonials,
  readAdminTestimonial,
  readAdminTestimonials,
  reorderTestimonials,
  saveTestimonial,
} from "../server/service";

/** The public answer may sit on a CDN for a minute, then be served stale while it refreshes (TST-021, as EXP-021). */
export const PUBLIC_TESTIMONIALS_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

/**
 * Every admin testimonials body is capped at 64 KB (413 `payload_too_large`, TST-020): a quote is at most 400 code
 * points of plain text. Without a Content-Length the body is counted while it streams.
 */
export const TESTIMONIALS_MAX_BODY_BYTES = 64 * 1024;

export type TestimonialDeps = {
  db?: () => Db;
  /** Public list read (default: the cached `getVisibleTestimonials`, visible testimonials only, TST-008). */
  getVisible?: () => Promise<PublicTestimonial[]>;
  getStorage?: () => Promise<StorageDriver>;
  /** Whether an upload key is stored anywhere (never deleted by media processing or a testimonial write). */
  isReferenced?: (key: string) => Promise<boolean>;
  /** The `mediaProcess` budget (default: the Postgres limiter shared with every feature; TST-012). */
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: TESTIMONIALS_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

const uuid = z.uuid();
const NOT_FOUND = "Testimonial not found";

/** Unknown ids answer 404 `not_found` (TST-020); a malformed id is unknown too, so it never reaches the database. */
const knownIdShape: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!uuid.safeParse(c.req.param("id")).success) return apiError(c, 404, "not_found", NOT_FOUND);
  await next();
};

/** The HTTP answer of a write that changed nothing (TST-004..TST-007, TST-020). */
function failure(c: Context<AppEnv>, result: TestimonialFailure) {
  switch (result.code) {
    case "not_found":
      return apiError(c, 404, "not_found", NOT_FOUND);
    case "version_conflict":
      return apiError(
        c,
        409,
        "version_conflict",
        "This was changed elsewhere. Reload and try again.",
      );
    case "order_mismatch":
      return apiError(
        c,
        409,
        "order_mismatch",
        "The list changed elsewhere. Reload and try again.",
      );
    case "validation_failed":
      return apiError(c, 400, "validation_failed", "Validation failed", {
        issues: result.issues.map((issue) => ({
          path: issue.path.map(String),
          message: issue.message,
        })),
      });
  }
}

/** Maps thrown errors: an invalid upload is 400 `invalid_media` (TST-010); the rest go to the shared handler. */
function testimonialErrors(error: Error, c: Parameters<typeof errorHandler>[1]) {
  if (error instanceof InvalidMediaError) {
    return apiError(c, 400, "invalid_media", error.message, { reason: error.reason });
  }
  // Unconfigured storage (409 `storage_not_configured`, TST-012) and failed revalidations (500) are mapped by the
  // shared handler.
  return errorHandler(error, c);
}

/**
 * `GET /api/testimonials` (TST-021): the visible testimonials (TST-008) as the allow-listed payload, in order,
 * CDN-cacheable.
 */
export function publicTestimonialRoutes(deps: TestimonialDeps = {}) {
  const readVisible = deps.getVisible ?? getVisibleTestimonials;
  return new Hono<AppEnv>().get("/", async (c) => {
    const items = testimonialListPayload(await readVisible());
    c.header("Cache-Control", PUBLIC_TESTIMONIALS_CACHE_CONTROL);
    return c.json({ items });
  });
}

/**
 * `/api/admin/testimonials` (TST-020, TST-023): every route is guarded by `requireOwner` (a finished second factor;
 * origin-checked on writes), every body is Zod-validated under the 64 KB cap, every write is version-checked.
 */
export function adminTestimonialRoutes(resolveAuth: () => Auth, deps: TestimonialDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const service = () => ({ db: resolveDb() });
  const resolveStorage = () => (deps.getStorage ? deps.getStorage() : getStorage());
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isUploadKeyReferencedAnywhere(resolveDb(), key));
  const limitProcess =
    deps.rateLimit ?? ((id: string) => limitMediaProcess(id, { db: resolveDb() }));
  // Saves and deletes that drop a photo remove the objects nothing references any more (TST-013).
  const withMedia = () => ({ ...service(), getStorage: resolveStorage, isReferenced });
  const owner = requireOwner(resolveAuth);

  return new Hono<AppEnv>()
    .get("/", owner, async (c) => c.json(await readAdminTestimonials(service())))
    .post("/", owner, limitBody, validate("json", testimonialInputSchema), async (c) => {
      const result = await createTestimonial(c.req.valid("json"), service());
      if (!result.ok) return failure(c, result);
      return c.json({ testimonial: result.testimonial, orderVersion: result.orderVersion }, 201);
    })
    .put("/order", owner, limitBody, validate("json", testimonialOrderInputSchema), async (c) => {
      const { ids, version } = c.req.valid("json");
      const result = await reorderTestimonials(ids, version, service());
      if (!result.ok) return failure(c, result);
      return c.json({ orderVersion: result.orderVersion });
    })
    .post(
      "/media/process",
      owner,
      limitBody,
      validate("json", testimonialMediaProcessInputSchema),
      async (c) => {
        const ownerId = c.get("owner")?.id;
        if (!ownerId) throw new Error("requireOwner did not set the owner");
        // Resolve the driver first: unconfigured storage (409) does not use up the budget (TST-012). Processing has
        // its own bucket, apart from presign, shared with every feature.
        const storage = await resolveStorage();
        const limited = await limitProcess(ownerId);
        if (!limited.ok) {
          c.header("Retry-After", String(limited.retryAfterSeconds));
          return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
        }
        return c.json(
          await processTestimonialMedia(c.req.valid("json"), { storage, isReferenced }),
        );
      },
    )
    .get("/:id", owner, knownIdShape, async (c) => {
      const found = await readAdminTestimonial(c.req.param("id"), service());
      if (!found) return apiError(c, 404, "not_found", NOT_FOUND);
      return c.json(found);
    })
    .put(
      "/:id",
      owner,
      knownIdShape,
      limitBody,
      validate("json", testimonialSaveInputSchema),
      async (c) => {
        const { testimonial, version } = c.req.valid("json");
        const result = await saveTestimonial(c.req.param("id"), testimonial, version, withMedia());
        if (!result.ok) return failure(c, result);
        return c.json({ testimonial: result.testimonial });
      },
    )
    .delete(
      "/:id",
      owner,
      knownIdShape,
      limitBody,
      validate("json", testimonialVersionInputSchema),
      async (c) => {
        const result = await deleteTestimonial(
          c.req.param("id"),
          c.req.valid("json").version,
          withMedia(),
        );
        if (!result.ok) return failure(c, result);
        // The bumped order version, so the list's next reorder does not answer 409 (TST-005).
        return c.json({ ok: true, orderVersion: result.orderVersion });
      },
    )
    .onError(testimonialErrors);
}
