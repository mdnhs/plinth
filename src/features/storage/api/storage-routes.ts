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
/** An SVG logo is small markup; anything larger is refused before it is ever parsed (EXP-010). */
export const MAX_SVG_UPLOAD_BYTES = 1024 * 1024;
/** Raster images + PDF resumes; svg is rejected (scriptable) except as an experience logo (below). */
export const allowedContentTypes = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
  "application/pdf": "pdf",
} as const;

const SVG = "image/svg+xml";
type PresignContentType = keyof typeof allowedContentTypes | typeof SVG;
const presignContentTypes: [PresignContentType, ...PresignContentType[]] = [
  SVG,
  ...(Object.keys(allowedContentTypes) as (keyof typeof allowedContentTypes)[]),
];

/**
 * `purpose: "logo"` is the one upload that may be an SVG (EXP-010, OD-94): the experience pipeline rasterises it to
 * WebP and deletes it. Every other upload rejects SVG (MED-004).
 */
export const presignBodySchema = z
  .strictObject({
    contentType: z.enum(presignContentTypes),
    size: z.number().int().min(1).max(MAX_UPLOAD_BYTES),
    purpose: z.enum(["logo"]).optional(),
  })
  .superRefine((body, ctx) => {
    if (body.contentType !== SVG) return;
    if (body.purpose !== "logo") {
      ctx.addIssue({ code: "custom", path: ["contentType"], message: "SVG is accepted only for a logo" });
    } else if (body.size > MAX_SVG_UPLOAD_BYTES) {
      ctx.addIssue({ code: "custom", path: ["size"], message: "SVG logos must be at most 1 MB" });
    }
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
  const ext = contentType === SVG ? "svg" : allowedContentTypes[contentType];
  return `uploads/${now.getUTCFullYear()}/${randomUUID()}.${ext}`;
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
      // A raw SVG is stored as an opaque download until it is rasterised and deleted, so it never renders.
      const storedType = contentType === SVG ? "application/octet-stream" : contentType;
      const { url, headers } = await driver.presignPut({ key, contentType: storedType, maxBytes: size });
      return c.json({ key, url, headers });
    })
    .get("/cors-rule", requireOwner(resolveAuth), (c) =>
      c.json(buildCorsRule((deps.siteUrl ?? (() => getEnv().NEXT_PUBLIC_SITE_URL))())),
    );
}
