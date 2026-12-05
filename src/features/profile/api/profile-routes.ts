import { Hono } from "hono";
import { requireOwner, type Auth } from "@/features/auth";
import { getStorage, type StorageDriver } from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import { apiError, validate, type AppEnv } from "@/server/middleware";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit, type RateLimitResult } from "@/server/rate-limit/postgres";
import {
  mediaProcessInputSchema,
  profileDiscardInputSchema,
  profileVersionedInputSchema,
  type PublishedProfile,
} from "../schemas/profile";
import { InvalidMediaError, processUploadedProfileMedia } from "../server/media";
import {
  isUploadKeyReferenced,
  readAdminProfile,
  toPublicProfilePayload,
} from "../server/queries";
import {
  discardProfileDraft,
  getPublishedProfile,
  publishProfile,
  saveProfileDraft,
} from "../server/service";

export const PUBLIC_PROFILE_CACHE_CONTROL = "public, s-maxage=60, stale-while-revalidate=300";

export type ProfileDeps = {
  db?: () => Db;
  getPublished?: () => Promise<PublishedProfile | null>;
  /** Whether an upload key is in use (never deleted by media processing). */
  isReferenced?: (key: string) => Promise<boolean>;
  getStorage?: () => Promise<StorageDriver>;
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
};

/**
 * `GET /api/profile/public` (`PRO-008`): public published profile only, CDN-cacheable; 404 `not_found` until a
 * profile is published.
 */
export function publicProfileRoutes(deps: ProfileDeps = {}) {
  const read = deps.getPublished ?? getPublishedProfile;
  return new Hono<AppEnv>().get("/", async (c) => {
    const published = await read();
    if (!published) return apiError(c, 404, "not_found", "No published profile");
    c.header("Cache-Control", PUBLIC_PROFILE_CACHE_CONTROL);
    return c.json(toPublicProfilePayload(published));
  });
}

/** `/api/admin/profile` (`PRO-015`, `PRO-016`): every route is guarded by `requireOwner`. */
export function adminProfileRoutes(resolveAuth: () => Auth, deps: ProfileDeps = {}) {
  const resolveDb = () => deps.db?.() ?? getDb();
  const resolveStorage = () => (deps.getStorage ? deps.getStorage() : getStorage());
  const limitUpload =
    deps.rateLimit ??
    ((id: string) => rateLimit("upload", id, budgets.upload, { db: resolveDb() }));
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isUploadKeyReferenced(resolveDb(), key));

  return new Hono<AppEnv>()
    .get("/", requireOwner(resolveAuth), async (c) => c.json(await readAdminProfile(resolveDb())))
    .put(
      "/draft",
      requireOwner(resolveAuth),
      validate("json", profileVersionedInputSchema),
      async (c) => c.json(await saveProfileDraft(c.req.valid("json"), { db: resolveDb() })),
    )
    .post(
      "/publish",
      requireOwner(resolveAuth),
      validate("json", profileVersionedInputSchema),
      async (c) => c.json(await publishProfile(c.req.valid("json"), { db: resolveDb() })),
    )
    .post(
      "/discard",
      requireOwner(resolveAuth),
      validate("json", profileDiscardInputSchema),
      async (c) =>
        c.json(await discardProfileDraft(c.req.valid("json").version, { db: resolveDb() })),
    )
    .post(
      "/media/process",
      requireOwner(resolveAuth),
      validate("json", mediaProcessInputSchema),
      async (c) => {
        const owner = c.get("owner");
        if (!owner) throw new Error("requireOwner did not set the owner");
        // Resolve driver before consuming upload rate limit so unconfigured storage (409) is free.
        const driver = await resolveStorage();
        const limited = await limitUpload(owner.id);
        if (!limited.ok) {
          c.header("Retry-After", String(limited.retryAfterSeconds));
          return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
        }
        try {
          const result = await processUploadedProfileMedia(driver, c.req.valid("json"), {
            isReferenced,
          });
          return c.json(result);
        } catch (error) {
          if (error instanceof InvalidMediaError) {
            return apiError(c, 400, error.reason, error.message);
          }
          throw error;
        }
      },
    );
}

