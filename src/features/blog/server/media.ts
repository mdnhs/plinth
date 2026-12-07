import {
  getStorage,
  isUploadKeyReferencedAnywhere,
  processImageUpload,
  type ImageVariantSpec,
  type StorageDriver,
} from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import type { MediaVariant } from "@/server/db/schema";

export type BlogMediaKind = "cover" | "inline" | "og";

/** Upload size limits (BLG-013): 5 MB for covers and inline images, 10 MB for share images. */
export const BLOG_MEDIA_MAX_BYTES = {
  cover: 5 * 1024 * 1024,
  inline: 5 * 1024 * 1024,
  og: 10 * 1024 * 1024,
} as const satisfies Record<BlogMediaKind, number>;

/** A cover narrower than this is refused (BLG-013, OD-204); the aspect ratio is not enforced. */
export const BLOG_COVER_MIN_WIDTH = 1200;

const widths = (list: number[]): ImageVariantSpec[] =>
  list.map((width) => ({ suffix: `-w${width}`, width, fit: "inside" as const }));

/** Variant shapes (BLG-013, as PRJ-011); `uploadKeySchema` already accepts exactly these suffixes. */
const VARIANTS: Record<BlogMediaKind, readonly ImageVariantSpec[]> = {
  cover: widths([480, 960, 1600]),
  inline: widths([480, 960, 1600]),
  og: [{ suffix: "-og", width: 1200, height: 630, fit: "cover" }],
};

export type BlogMediaResult = {
  kind: BlogMediaKind;
  /** The largest variant: what a stored `key` field points at. */
  key: string;
  variants: MediaVariant[];
  /** The decoded source size. */
  width: number;
  height: number;
};

export type BlogMediaDeps = {
  /** The database the default reference lookup reads (default: `getDb()`); the service passes its own. */
  db?: Db;
  storage?: StorageDriver;
  /** Resolves the driver when `storage` is not given (default: the configured R2 driver). */
  getStorage?: () => Promise<StorageDriver>;
  /** True when any feature stores the key; such a key is never deleted (default: every registered source). */
  isReferenced?: (key: string) => Promise<boolean>;
};

/** The default reference lookup: every registered source, on the injected database (else `getDb()`). */
const referencedAnywhere = (deps: BlogMediaDeps) => (key: string) =>
  isUploadKeyReferencedAnywhere(deps.db ?? getDb(), key);

/**
 * Verifies and converts an uploaded cover, inline image or share image (BLG-013) into WebP variants through
 * the shared `processImageUpload` pipeline, and deletes the original. Throws `InvalidMediaError` (400
 * `invalid_media`) after deleting the object unless some feature stores the key, and `StorageNotConfiguredError`
 * (409) when storage is not set up (BLG-014).
 */
export async function processBlogMedia(
  input: { key: string; kind: BlogMediaKind },
  deps: BlogMediaDeps = {},
): Promise<BlogMediaResult> {
  const storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  const maxBytes = BLOG_MEDIA_MAX_BYTES[input.kind];
  const image = await processImageUpload(storage, {
    key: input.key,
    maxBytes,
    variants: VARIANTS[input.kind],
    isReferenced: deps.isReferenced ?? referencedAnywhere(deps),
    minWidth: input.kind === "cover" ? BLOG_COVER_MIN_WIDTH : undefined,
    messages: {
      tooLarge: `File must be smaller than ${maxBytes / 1024 / 1024} MB.`,
      invalidType: "Please upload a JPG, PNG or WebP image.",
      pixelLimit: "Image must be at most 40 megapixels.",
      tooSmall: `Use an image at least ${BLOG_COVER_MIN_WIDTH} px wide`,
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
 * Removes the objects a post held `before` a write and no longer holds `after` it (BLG-015), each only when no
 * feature references it any more. Call it after the write committed (and, for a publish or delete, after the
 * revalidation). Best effort: unconfigured storage, a failing lookup (counts as referenced) or a failing delete keeps
 * the object; it never throws.
 */
export async function cleanupBlogMedia(
  before: Iterable<string>,
  after: ReadonlySet<string>,
  deps: BlogMediaDeps = {},
  label = "cleanup",
): Promise<void> {
  const dropped = [...before].filter((key) => !after.has(key));
  if (dropped.length === 0) return;
  let storage: StorageDriver;
  try {
    storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  } catch (error) {
    console.error(`blog ${label}: storage unavailable, objects kept`, error);
    return;
  }
  const isReferenced = deps.isReferenced ?? referencedAnywhere(deps);
  for (const key of dropped) {
    const referenced = await isReferenced(key).catch((error: unknown) => {
      console.error(`blog ${label}: reference lookup failed, object kept`, key, error);
      return true;
    });
    if (referenced) continue;
    await storage.delete(key).catch((error: unknown) => {
      console.error(`blog ${label}: could not delete object`, key, error);
    });
  }
}
