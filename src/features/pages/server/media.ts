import {
  getStorage,
  isUploadKeyReferencedAnywhere,
  processImageUpload,
  type ImageVariantSpec,
  type StorageDriver,
} from "@/features/storage";
import { getDb, type Db } from "@/server/db/client";
import type { MediaVariant } from "@/server/db/schema";
import type { PagesMediaProcessInput } from "../schemas/pages";

/** The upload size limit of a body image (PGS-007, as the Projects photos): 5 MB. */
export const PAGES_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Body image variants (RTE-004, as the Projects photos); `uploadKeySchema` accepts exactly these suffixes. */
const VARIANTS: readonly ImageVariantSpec[] = [480, 960, 1600].map((width) => ({
  suffix: `-w${width}`,
  width,
  fit: "inside" as const,
}));

export type PagesMediaResult = {
  kind: "photo";
  /** The largest variant: what the rich text image `src` stores. */
  key: string;
  variants: MediaVariant[];
  width: number;
  height: number;
};

export type PagesMediaDeps = {
  /** The database the default reference lookup reads (default: `getDb()`); the service passes its own. */
  db?: Db;
  storage?: StorageDriver;
  /** Resolves the driver when `storage` is not given (default: the configured R2 driver). */
  getStorage?: () => Promise<StorageDriver>;
  /** True when any feature stores the key; such a key is never deleted (default: every registered source). */
  isReferenced?: (key: string) => Promise<boolean>;
};

const referencedAnywhere = (deps: PagesMediaDeps) => (key: string) =>
  isUploadKeyReferencedAnywhere(deps.db ?? getDb(), key);

/**
 * Verifies and converts an uploaded body image (PGS-007, RTE-004) into WebP variants through the shared
 * `processImageUpload` pipeline, and deletes the original. Throws `InvalidMediaError` (400 `invalid_media`) and
 * `StorageNotConfiguredError` (409) like the other slices.
 */
export async function processPagesMedia(
  input: PagesMediaProcessInput,
  deps: PagesMediaDeps = {},
): Promise<PagesMediaResult> {
  const storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  const image = await processImageUpload(storage, {
    key: input.key,
    maxBytes: PAGES_IMAGE_MAX_BYTES,
    variants: VARIANTS,
    isReferenced: deps.isReferenced ?? referencedAnywhere(deps),
    messages: {
      tooLarge: `File must be smaller than ${PAGES_IMAGE_MAX_BYTES / 1024 / 1024} MB.`,
      invalidType: "Please upload a JPG, PNG or WebP image.",
      pixelLimit: "Image must be at most 40 megapixels.",
      tooSmall: "Image is too small",
    },
  });
  const largest = image.variants[image.variants.length - 1];
  if (!largest) throw new Error("media pipeline produced no variant");
  return {
    kind: "photo",
    key: largest.key,
    variants: image.variants,
    width: image.width,
    height: image.height,
  };
}

/**
 * Removes the objects a page held `before` a save and no longer holds `after` it (PGS-007), each only when no feature
 * references it any more. Call it after the save committed and after the revalidation. Best effort: unconfigured
 * storage, a failing lookup (counts as referenced) or a failing delete keeps the object; it never throws.
 */
export async function cleanupPagesMedia(
  before: Iterable<string>,
  after: ReadonlySet<string>,
  deps: PagesMediaDeps = {},
): Promise<void> {
  const dropped = [...before].filter((key) => !after.has(key));
  if (dropped.length === 0) return;
  let storage: StorageDriver;
  try {
    storage = deps.storage ?? (await (deps.getStorage ?? getStorage)());
  } catch (error) {
    console.error("pages cleanup: storage unavailable, objects kept", error);
    return;
  }
  const isReferenced = deps.isReferenced ?? referencedAnywhere(deps);
  for (const key of dropped) {
    const referenced = await isReferenced(key).catch((error: unknown) => {
      console.error("pages cleanup: reference lookup failed, object kept", key, error);
      return true;
    });
    if (referenced) continue;
    await storage.delete(key).catch((error: unknown) => {
      console.error("pages cleanup: could not delete object", key, error);
    });
  }
}
