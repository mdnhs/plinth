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
  educationInputSchema,
  educationMediaProcessInputSchema,
  educationOrderInputSchema,
  educationSaveInputSchema,
  educationVersionInputSchema,
  type PublicEducation,
} from "../schemas/education";
import type { EducationFailure } from "../server/errors";
import { processEducationMedia } from "../server/media";
import { educationListPayload } from "../server/public-view";
import {
  createEducation,
  deleteEducation,
  getVisibleEducation,
  readAdminEducation,
  readAdminEducationList,
  reorderEducation,
  saveEducation,
} from "../server/service";

/** The public answer may sit on a CDN for a minute, then be served stale while it refreshes (EDU-021, as EXP-021). */
export const PUBLIC_EDUCATION_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

/**
 * Every admin education body is capped at 64 KB (413 `payload_too_large`, EDU-020): entries are short plain text
 * (OD-163, no rich text). Without a Content-Length the body is counted while it streams.
 */
export const EDUCATION_MAX_BODY_BYTES = 64 * 1024;

export type EducationDeps = {
  db?: () => Db;
  /** Public list read (default: the cached `getVisibleEducation`, visible entries only, EDU-008). */
  getVisible?: () => Promise<PublicEducation[]>;
  getStorage?: () => Promise<StorageDriver>;
  /** Whether an upload key is stored anywhere (never deleted by media processing or an entry write). */
  isReferenced?: (key: string) => Promise<boolean>;
  /** The `mediaProcess` budget (default: the Postgres limiter, 30 per hour per owner; EDU-012). */
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: EDUCATION_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

const uuid = z.uuid();
const NOT_FOUND = "Education entry not found";

/** Unknown ids answer 404 `not_found` (EDU-020); a malformed id is unknown too, so it never reaches the database. */
const knownIdShape: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!uuid.safeParse(c.req.param("id")).success) return apiError(c, 404, "not_found", NOT_FOUND);
  await next();
};

/** The HTTP answer of a write that changed nothing (EDU-004..EDU-007, EDU-020). */
function failure(c: Context<AppEnv>, result: EducationFailure) {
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
    case "validation_failed":
      return apiError(c, 400, "validation_failed", "Validation failed", {
        issues: result.issues.map((issue) => ({
          path: issue.path.map(String),
          message: issue.message,
        })),
      });
  }
}

/** Maps thrown errors: an invalid upload is 400 `invalid_media` (EDU-010); the rest go to the shared handler. */
function educationErrors(error: Error, c: Parameters<typeof errorHandler>[1]) {
  if (error instanceof InvalidMediaError) {
    return apiError(c, 400, "invalid_media", error.message, { reason: error.reason });
  }
  // Unconfigured storage (409) and failed revalidations (500) are mapped by the shared handler.
  return errorHandler(error, c);
}

/**
 * `GET /api/education` (EDU-021): the visible entries (EDU-008) as the allow-listed payload, CDN-cacheable. The
 * display strings are derived from the current year at request time.
 */
export function publicEducationRoutes(deps: EducationDeps = {}) {
  const readVisible = deps.getVisible ?? getVisibleEducation;
  return new Hono<AppEnv>().get("/", async (c) => {
    const items = educationListPayload(await readVisible(), new Date());
    c.header("Cache-Control", PUBLIC_EDUCATION_CACHE_CONTROL);
    return c.json({ items });
  });
}

/**
 * `/api/admin/education` (EDU-020, EDU-023): every route is guarded by `requireOwner` (a finished second factor;
 * origin-checked on writes), every body is Zod-validated under the 64 KB cap, every write is version-checked.
 */
export function adminEducationRoutes(resolveAuth: () => Auth, deps: EducationDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const service = () => ({ db: resolveDb() });
  const resolveStorage = () => (deps.getStorage ? deps.getStorage() : getStorage());
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isUploadKeyReferencedAnywhere(resolveDb(), key));
  const limitProcess =
    deps.rateLimit ?? ((id: string) => limitMediaProcess(id, { db: resolveDb() }));
  // Saves and deletes that drop a logo remove the objects nothing references any more (EDU-013).
  const withMedia = () => ({ ...service(), getStorage: resolveStorage, isReferenced });
  const owner = requireOwner(resolveAuth);

  return new Hono<AppEnv>()
    .get("/", owner, async (c) => c.json(await readAdminEducationList(service())))
    .post("/", owner, limitBody, validate("json", educationInputSchema), async (c) => {
      const result = await createEducation(c.req.valid("json"), service());
      if (!result.ok) return failure(c, result);
      return c.json({ entry: result.entry, orderVersion: result.orderVersion }, 201);
    })
    .put("/order", owner, limitBody, validate("json", educationOrderInputSchema), async (c) => {
      const { ids, version } = c.req.valid("json");
      const result = await reorderEducation(ids, version, service());
      if (!result.ok) return failure(c, result);
      return c.json({ orderVersion: result.orderVersion });
    })
    .post(
      "/media/process",
      owner,
      limitBody,
      validate("json", educationMediaProcessInputSchema),
      async (c) => {
        const ownerId = c.get("owner")?.id;
        if (!ownerId) throw new Error("requireOwner did not set the owner");
        // Resolve the driver first: unconfigured storage (409) does not use up the budget (EDU-012). Processing has
        // its own bucket, apart from presign (EXP-090).
        const storage = await resolveStorage();
        const limited = await limitProcess(ownerId);
        if (!limited.ok) {
          c.header("Retry-After", String(limited.retryAfterSeconds));
          return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
        }
        return c.json(await processEducationMedia(c.req.valid("json"), { storage, isReferenced }));
      },
    )
    .get("/:id", owner, knownIdShape, async (c) => {
      const found = await readAdminEducation(c.req.param("id"), service());
      if (!found) return apiError(c, 404, "not_found", NOT_FOUND);
      return c.json(found);
    })
    .put(
      "/:id",
      owner,
      knownIdShape,
      limitBody,
      validate("json", educationSaveInputSchema),
      async (c) => {
        const { education, version } = c.req.valid("json");
        const result = await saveEducation(c.req.param("id"), education, version, withMedia());
        if (!result.ok) return failure(c, result);
        return c.json({ entry: result.entry });
      },
    )
    .delete(
      "/:id",
      owner,
      knownIdShape,
      limitBody,
      validate("json", educationVersionInputSchema),
      async (c) => {
        const result = await deleteEducation(
          c.req.param("id"),
          c.req.valid("json").version,
          withMedia(),
        );
        if (!result.ok) return failure(c, result);
        return c.json({ ok: true, orderVersion: result.orderVersion });
      },
    )
    .onError(educationErrors);
}
