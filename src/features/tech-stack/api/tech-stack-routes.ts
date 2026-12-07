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
  displaySettingsSaveInputSchema,
  groupInputSchema,
  groupSaveInputSchema,
  techStackMediaProcessInputSchema,
  techStackOrderInputSchema,
  techStackVersionInputSchema,
  technologyInputSchema,
  technologySaveInputSchema,
  type PublicTechStack,
} from "../schemas/tech-stack";
import type { TechStackFailure } from "../server/errors";
import { processTechStackMedia } from "../server/media";
import { techStackPayload } from "../server/public-view";
import {
  createGroup,
  createTechnology,
  deleteGroup,
  deleteTechnology,
  getVisibleTechStack,
  readAdminTechStack,
  readAdminTechnology,
  renameGroup,
  reorderGroups,
  reorderTechnologies,
  saveDisplaySettings,
  saveTechnology,
} from "../server/service";

/** The public answer may sit on a CDN for a minute, then be served stale while it refreshes (TEC-021, as EXP-021). */
export const PUBLIC_TECH_STACK_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

/**
 * Every admin tech stack body is capped at 64 KB (413 `payload_too_large`, TEC-020): names are short plain text.
 * Without a Content-Length the body is counted while it streams.
 */
export const TECH_STACK_MAX_BODY_BYTES = 64 * 1024;

export type TechStackDeps = {
  db?: () => Db;
  /** Public read (default: the cached `getVisibleTechStack`, visible technologies only, TEC-008). */
  getVisible?: () => Promise<PublicTechStack>;
  getStorage?: () => Promise<StorageDriver>;
  /** Whether an upload key is stored anywhere (never deleted by media processing or a write). */
  isReferenced?: (key: string) => Promise<boolean>;
  /** The `mediaProcess` budget (default: the Postgres limiter, 30 per hour per owner; TEC-014). */
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

const limitBody: MiddlewareHandler<AppEnv> = bodyLimit({
  maxSize: TECH_STACK_MAX_BODY_BYTES,
  onError: (c) => apiError(c, 413, "payload_too_large", "The request is too large."),
});

const uuid = z.uuid();
const NOT_FOUND = "Technology or group not found";

/** Unknown ids answer 404 `not_found` (TEC-020); a malformed id is unknown too, so it never reaches the database. */
const knownIdShape: MiddlewareHandler<AppEnv> = async (c, next) => {
  if (!uuid.safeParse(c.req.param("id")).success) return apiError(c, 404, "not_found", NOT_FOUND);
  await next();
};

const issuesOf = (issues: { path: (string | number)[]; message: string }[]) =>
  issues.map((issue) => ({ path: issue.path.map(String), message: issue.message }));

/** The HTTP answer of a write that changed nothing (TEC-003..TEC-010, TEC-020). */
function failure(c: Context<AppEnv>, result: TechStackFailure) {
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
    case "name_taken":
      return apiError(c, 409, "name_taken", "A group with this name already exists.", {
        issues: issuesOf(result.issues),
      });
    case "validation_failed":
      return apiError(c, 400, "validation_failed", "Validation failed", {
        issues: issuesOf(result.issues),
      });
  }
}

/** Maps thrown errors: an invalid upload is 400 `invalid_media` (TEC-012); the rest go to the shared handler. */
function techStackErrors(error: Error, c: Parameters<typeof errorHandler>[1]) {
  if (error instanceof InvalidMediaError) {
    return apiError(c, 400, "invalid_media", error.message, { reason: error.reason });
  }
  // Unconfigured storage (409) and failed revalidations (500) are mapped by the shared handler.
  return errorHandler(error, c);
}

/** `GET /api/tech-stack` (TEC-021): the visible stack (TEC-008) as the allow-listed payload, CDN-cacheable. */
export function publicTechStackRoutes(deps: TechStackDeps = {}) {
  const readVisible = deps.getVisible ?? getVisibleTechStack;
  return new Hono<AppEnv>().get("/", async (c) => {
    const payload = techStackPayload(await readVisible());
    c.header("Cache-Control", PUBLIC_TECH_STACK_CACHE_CONTROL);
    return c.json(payload);
  });
}

/**
 * `/api/admin/tech-stack` (TEC-020, TEC-023): every route is guarded by `requireOwner` (a finished second factor;
 * origin-checked on writes), every body is Zod-validated under the 64 KB cap, every write is version-checked.
 * Answers carry the bumped order versions, so the next reorder after a create or delete does not answer 409.
 */
export function adminTechStackRoutes(resolveAuth: () => Auth, deps: TechStackDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const service = () => ({ db: resolveDb() });
  const resolveStorage = () => (deps.getStorage ? deps.getStorage() : getStorage());
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isUploadKeyReferencedAnywhere(resolveDb(), key));
  const limitProcess =
    deps.rateLimit ?? ((id: string) => limitMediaProcess(id, { db: resolveDb() }));
  // Saves and deletes that drop a logo remove the objects nothing references any more (TEC-015).
  const withMedia = () => ({ ...service(), getStorage: resolveStorage, isReferenced });
  const owner = requireOwner(resolveAuth);
  const id = (c: Context<AppEnv>) => c.req.param("id")!;

  return (
    new Hono<AppEnv>()
      .get("/", owner, async (c) => c.json(await readAdminTechStack(service())))
      // Groups (TEC-007, TEC-009). `/groups/order` is registered before `/groups/:id`.
      .post("/groups", owner, limitBody, validate("json", groupInputSchema), async (c) => {
        const result = await createGroup(c.req.valid("json"), service());
        if (!result.ok) return failure(c, result);
        return c.json({ group: result.group, groupsVersion: result.groupsVersion }, 201);
      })
      .put(
        "/groups/order",
        owner,
        limitBody,
        validate("json", techStackOrderInputSchema),
        async (c) => {
          const { ids, version } = c.req.valid("json");
          const result = await reorderGroups(ids, version, service());
          if (!result.ok) return failure(c, result);
          return c.json({ groupsVersion: result.groupsVersion });
        },
      )
      .put(
        "/groups/:id",
        owner,
        knownIdShape,
        limitBody,
        validate("json", groupSaveInputSchema),
        async (c) => {
          const { group, version } = c.req.valid("json");
          const result = await renameGroup(id(c), group, version, service());
          if (!result.ok) return failure(c, result);
          return c.json({ group: result.group });
        },
      )
      .delete(
        "/groups/:id",
        owner,
        knownIdShape,
        limitBody,
        validate("json", techStackVersionInputSchema),
        async (c) => {
          const result = await deleteGroup(id(c), c.req.valid("json").version, withMedia());
          if (!result.ok) return failure(c, result);
          // The bumped group order version (TEC-020).
          return c.json({ ok: true, version: result.groupsVersion });
        },
      )
      .put(
        "/groups/:id/order",
        owner,
        knownIdShape,
        limitBody,
        validate("json", techStackOrderInputSchema),
        async (c) => {
          const { ids, version } = c.req.valid("json");
          const result = await reorderTechnologies(id(c), ids, version, service());
          if (!result.ok) return failure(c, result);
          return c.json({ groupVersion: result.groupVersion });
        },
      )
      // Technologies (TEC-003..TEC-005).
      .post(
        "/technologies",
        owner,
        limitBody,
        validate("json", technologyInputSchema),
        async (c) => {
          const result = await createTechnology(c.req.valid("json"), service());
          if (!result.ok) return failure(c, result);
          return c.json({ technology: result.technology, groupVersion: result.groupVersion }, 201);
        },
      )
      .get("/technologies/:id", owner, knownIdShape, async (c) => {
        const found = await readAdminTechnology(id(c), service());
        if (!found) return apiError(c, 404, "not_found", NOT_FOUND);
        return c.json(found);
      })
      .put(
        "/technologies/:id",
        owner,
        knownIdShape,
        limitBody,
        validate("json", technologySaveInputSchema),
        async (c) => {
          const { technology, version } = c.req.valid("json");
          const result = await saveTechnology(id(c), technology, version, withMedia());
          if (!result.ok) return failure(c, result);
          return c.json({ technology: result.technology, groupVersions: result.groupVersions });
        },
      )
      .delete(
        "/technologies/:id",
        owner,
        knownIdShape,
        limitBody,
        validate("json", techStackVersionInputSchema),
        async (c) => {
          const result = await deleteTechnology(id(c), c.req.valid("json").version, withMedia());
          if (!result.ok) return failure(c, result);
          // The bumped version of the technology's group (TEC-020).
          return c.json({ ok: true, groupId: result.groupId, version: result.groupVersion });
        },
      )
      // Display settings (TEC-010).
      .put(
        "/settings",
        owner,
        limitBody,
        validate("json", displaySettingsSaveInputSchema),
        async (c) => {
          const { settings, version } = c.req.valid("json");
          const result = await saveDisplaySettings(settings, version, service());
          if (!result.ok) return failure(c, result);
          return c.json({ settings: result.settings, settingsVersion: result.settingsVersion });
        },
      )
      // Logo processing (TEC-012, TEC-013, TEC-014).
      .post(
        "/media/process",
        owner,
        limitBody,
        validate("json", techStackMediaProcessInputSchema),
        async (c) => {
          const ownerId = c.get("owner")?.id;
          if (!ownerId) throw new Error("requireOwner did not set the owner");
          // Resolve the driver first: unconfigured storage (409) does not use up the budget (TEC-014).
          const storage = await resolveStorage();
          const limited = await limitProcess(ownerId);
          if (!limited.ok) {
            c.header("Retry-After", String(limited.retryAfterSeconds));
            return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
          }
          return c.json(
            await processTechStackMedia(c.req.valid("json"), { storage, isReferenced }),
          );
        },
      )
      .onError(techStackErrors)
  );
}
