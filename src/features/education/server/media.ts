import {
  getStorage,
  isUploadKeyReferencedAnywhere,
  LOGO_MAX_BYTES,
  LOGO_VARIANTS,
  processImageUpload,
  type StorageDriver,
} from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import type { MediaVariant } from "@/server/db/schema";

export type EducationMediaKind = "logo";

/** The largest logo upload (EDU-010), a rasterised SVG logo included: the shared logo limit. */
export const EDUCATION_LOGO_MAX_BYTES = LOGO_MAX_BYTES;

export type EducationMediaResult = {
  kind: EducationMediaKind;
  /** The `-w256` variant: what an entry's `logoKey` stores. */
  key: string;
  variants: MediaVariant[];
  /** The decoded source size. */
  width: number;
  height: number;
};

export type EducationMediaDeps = {
  /** The database the default reference lookup reads (default: `getDb()`); the service passes its own. */
  db?: Db;
  storage?: StorageDriver;
  /** Resolves the driver when `storage` is not given (default: the configured R2 driver). */
  getStorage?: () => Promise<StorageDriver>;
  /** True when any feature stores the key; such a key is never deleted (default: every registered source). */
  isReferenced?: (key: string) => Promise<boolean>;
};

const referencedAnywhere = (deps: EducationMediaDeps) => (key: string) =>
  isUploadKeyReferencedAnywhere(deps.db ?? getDb(), key);

/**
 * Verifies and converts an uploaded institution logo (EDU-010, EDU-011) into the shared logo variants (`-w128`,
 * `-w256` squares, the whole logo contained with transparent padding) through `processImageUpload`, and deletes the
 * original. Raster uploads only: an SVG logo is rasterised to PNG in the admin browser (OD-94), so the server never
 * parses SVG. Throws `InvalidMediaError` (400 `invalid_media`) after deleting the object unless some feature stores
 * the key, and `StorageNotConfiguredError` (409) when storage is not set up.
 */
export async function processEducationMedia(
  input: { key: string; kind: EducationMediaKind },
  deps: EducationMediaDeps = {},
): Promise<EducationMediaResult> {
  const storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  const image = await processImageUpload(storage, {
    key: input.key,
    maxBytes: EDUCATION_LOGO_MAX_BYTES,
    variants: LOGO_VARIANTS,
    isReferenced: deps.isReferenced ?? referencedAnywhere(deps),
    messages: {
      tooLarge: `File must be smaller than ${EDUCATION_LOGO_MAX_BYTES / 1024 / 1024} MB.`,
      invalidType: "Please upload an SVG, PNG, JPG or WebP logo.",
      pixelLimit: "Image must be at most 40 megapixels.",
    },
  });
  const largest = image.variants[image.variants.length - 1];
  if (!largest) throw new Error("media pipeline produced no variant");
  return {
    kind: input.kind,
    key: largest.key,
    variants: image.variants,
    width: image.width,
    height: image.height,
  };
}

/**
 * Removes the objects an entry held `before` a write and no longer holds `after` it (EDU-013), each only when no
 * feature references it any more. Call it after the write committed and after the revalidation. Best effort:
 * unconfigured storage, a failing lookup (counts as referenced) or a failing delete keeps the object; it never throws.
 */
export async function cleanupEducationMedia(
  before: Iterable<string>,
  after: ReadonlySet<string>,
  deps: EducationMediaDeps = {},
  label = "cleanup",
): Promise<void> {
  const dropped = [...before].filter((key) => !after.has(key));
  if (dropped.length === 0) return;
  let storage: StorageDriver;
  try {
    storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  } catch (error) {
    console.error(`education ${label}: storage unavailable, objects kept`, error);
    return;
  }
  const isReferenced = deps.isReferenced ?? referencedAnywhere(deps);
  for (const key of dropped) {
    const referenced = await isReferenced(key).catch((error: unknown) => {
      console.error(`education ${label}: reference lookup failed, object kept`, key, error);
      return true;
    });
    if (referenced) continue;
    await storage.delete(key).catch((error: unknown) => {
      console.error(`education ${label}: could not delete object`, key, error);
    });
  }
}
