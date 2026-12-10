import {
  getStorage,
  isUploadKeyReferencedAnywhere,
  LOGO_MAX_BYTES,
  processImageUpload,
  TESTIMONIAL_AVATAR_VARIANTS,
  type StorageDriver,
} from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import type { MediaVariant } from "@/server/db/schema";

export type TestimonialMediaKind = "avatar";

/** The largest photo upload (TST-010): 5 MB, the shared small-image limit. */
export const TESTIMONIAL_PHOTO_MAX_BYTES = LOGO_MAX_BYTES;
/** The smallest photo side (TST-010): twice the 40px avatar. */
export const TESTIMONIAL_PHOTO_MIN_PX = 80;

export type TestimonialMediaResult = {
  kind: TestimonialMediaKind;
  /** The `-w256` variant: what a testimonial's `avatarKey` stores. */
  key: string;
  variants: MediaVariant[];
  /** The decoded source size. */
  width: number;
  height: number;
};

export type TestimonialMediaDeps = {
  /** The database the default reference lookup reads (default: `getDb()`); the service passes its own. */
  db?: Db;
  storage?: StorageDriver;
  /** Resolves the driver when `storage` is not given (default: the configured R2 driver). */
  getStorage?: () => Promise<StorageDriver>;
  /** True when any feature stores the key; such a key is never deleted (default: every registered source). */
  isReferenced?: (key: string) => Promise<boolean>;
};

const referencedAnywhere = (deps: TestimonialMediaDeps) => (key: string) =>
  isUploadKeyReferencedAnywhere(deps.db ?? getDb(), key);

/**
 * Verifies and converts an uploaded photo (TST-010, TST-011) into `TESTIMONIAL_AVATAR_VARIANTS` (`-w128`, `-w256`
 * squares, cover-cropped by the shared pipeline) through `processImageUpload`, and deletes the original. Raster only
 * (JPEG, PNG, WebP by magic bytes; a photo is never SVG), at most 5 MB and 40 megapixels, at least 80 x 80 px.
 * Throws `InvalidMediaError` (400 `invalid_media`) after deleting the object unless some feature stores the key, and
 * `StorageNotConfiguredError` (409) when storage is not set up.
 */
export async function processTestimonialMedia(
  input: { key: string; kind: TestimonialMediaKind },
  deps: TestimonialMediaDeps = {},
): Promise<TestimonialMediaResult> {
  const storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  const image = await processImageUpload(storage, {
    key: input.key,
    maxBytes: TESTIMONIAL_PHOTO_MAX_BYTES,
    variants: TESTIMONIAL_AVATAR_VARIANTS,
    isReferenced: deps.isReferenced ?? referencedAnywhere(deps),
    minWidth: TESTIMONIAL_PHOTO_MIN_PX,
    minHeight: TESTIMONIAL_PHOTO_MIN_PX,
    messages: {
      tooLarge: `File must be smaller than ${TESTIMONIAL_PHOTO_MAX_BYTES / 1024 / 1024} MB.`,
      invalidType: "Please upload a JPG, PNG or WebP photo.",
      pixelLimit: "Image must be at most 40 megapixels.",
      tooSmall: `Photo must be at least ${TESTIMONIAL_PHOTO_MIN_PX} × ${TESTIMONIAL_PHOTO_MIN_PX} px.`,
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
 * Removes the objects a testimonial held `before` a write and no longer holds `after` it (TST-013), each only when
 * no feature references it any more. Call it after the write committed and after the revalidation. Best effort:
 * unconfigured storage, a failing lookup (counts as referenced) or a failing delete keeps the object; it never throws.
 */
export async function cleanupTestimonialMedia(
  before: Iterable<string>,
  after: ReadonlySet<string>,
  deps: TestimonialMediaDeps = {},
  label = "cleanup",
): Promise<void> {
  const dropped = [...before].filter((key) => !after.has(key));
  if (dropped.length === 0) return;
  let storage: StorageDriver;
  try {
    storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  } catch (error) {
    console.error(`testimonials ${label}: storage unavailable, objects kept`, error);
    return;
  }
  const isReferenced = deps.isReferenced ?? referencedAnywhere(deps);
  for (const key of dropped) {
    const referenced = await isReferenced(key).catch((error: unknown) => {
      console.error(`testimonials ${label}: reference lookup failed, object kept`, key, error);
      return true;
    });
    if (referenced) continue;
    await storage.delete(key).catch((error: unknown) => {
      console.error(`testimonials ${label}: could not delete object`, key, error);
    });
  }
}
