import { randomUUID } from "node:crypto";
import { Hono } from "hono";
import { z } from "zod";
import { requireOwner, type Auth } from "@/features/auth";
import { getEnv } from "@/server/env";
import { apiError, validate, type AppEnv } from "@/server/middleware";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit, type RateLimitResult } from "@/server/rate-limit/postgres";
import { buildCorsRule } from "../server/cors-rule";
import type { StorageDriver, StorageTestResult } from "../server/driver";
import { getStorage } from "../server/get-storage";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
/**
 * Raster images + PDF resumes. SVG is rejected for every upload (scriptable, and the server never parses or
 * rasterises it): an SVG logo is rasterised to PNG in the admin browser first (EXP-010, OD-94).
 */
export const allowedContentTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "application/pdf": "pdf",
} as const;

type PresignContentType = keyof typeof allowedContentTypes;

export const presignBodySchema = z.strictObject({
  contentType: z.enum(Object.keys(allowedContentTypes) as [PresignContentType, ...PresignContentType[]]),
  size: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
});

export type StorageDeps = {
  getStorage?: () => Promise<StorageDriver>;
  rateLimit?: (ownerId: string) => Promise<RateLimitResult>;
  siteUrl?: () => string;
  now?: () => Date;
  recordTestResult?: (result: StorageTestResult) => Promise<void>;
};

/** Server-generated object key; the client never supplies any part of it. */
export function generateKey(contentType: PresignContentType, now: Date): string {
  return `uploads/${now.getUTCFullYear()}/${randomUUID()}.${allowedContentTypes[contentType]}`;
}

/** `/api/admin/storage` (MED-004, MED-005): every route is guarded by requireOwner. */
export function adminStorageRoutes(resolveAuth: () => Auth, deps: StorageDeps = {}) {
  const storage = deps.getStorage ?? (() => getStorage());
  const limit = deps.rateLimit ?? ((id: string) => rateLimit("upload", id, budgets.upload));
  return new Hono<AppEnv>()
    .post("/test", requireOwner(resolveAuth), async (c) => {
      const res = await (await storage()).test();
      await deps.recordTestResult?.(res);
      return c.json(res);
    })
    .post("/presign", requireOwner(resolveAuth), validate("json", presignBodySchema), async (c) => {
      const owner = c.get("owner");
      if (!owner) throw new Error("requireOwner did not set the owner");
      // Resolve the driver first so a 409 (not configured) does not use up the upload budget.
      const driver = await storage();
      const limited = await limit(owner.id);
      if (!limited.ok) {
        c.header("Retry-After", String(limited.retryAfterSeconds));
        return apiError(c, 429, "rate_limited", "Too many uploads. Try again later.");
      }
      const { contentType, size } = c.req.valid("json");
      const key = generateKey(contentType, (deps.now ?? (() => new Date()))());
      const { url, headers } = await driver.presignPut({ key, contentType, maxBytes: size });
      return c.json({ key, url, headers });
    })
    .get("/cors-rule", requireOwner(resolveAuth), (c) =>
      c.json(buildCorsRule((deps.siteUrl ?? (() => getEnv().NEXT_PUBLIC_SITE_URL))())),
    );
}
