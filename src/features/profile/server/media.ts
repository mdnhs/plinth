import {
  InvalidMediaError,
  MAX_IMAGE_INPUT_PIXELS,
  MAX_UPLOAD_BYTES,
  detectMagicBytes,
  processImageUpload,
  type StorageDriver,
} from "@/features/storage";
import type { ProfileMediaVariant } from "@/server/db/schema";
import { PROFILE_AVATAR_WIDTHS } from "@/shared/lib/r2-image-loader";

export { InvalidMediaError, detectMagicBytes };

export const MIN_AVATAR_DIMENSION = 400;
/** Largest avatar the pipeline decodes (`PRO-011`): 40 megapixels, so a small file cannot expand into a huge bitmap. */
export const MAX_AVATAR_INPUT_PIXELS = MAX_IMAGE_INPUT_PIXELS;

export type ProcessAvatarResult = {
  kind: "avatar";
  key: string;
  variants: ProfileMediaVariant[];
  width: number;
  height: number;
};

export type ProcessResumeResult = {
  kind: "resume";
  key: string;
  fileName: string;
  sizeBytes: number;
  uploadedAt: string;
};

export type ProcessProfileMediaResult = ProcessAvatarResult | ProcessResumeResult;

export type ProcessProfileMediaDeps = {
  /** True when the key is in use by the profile (published or draft) or settings: such a key is never deleted. */
  isReferenced: (key: string) => Promise<boolean>;
};

/**
 * Verifies an uploaded R2 object (`PRO-011`, `PRO-012`): deletes invalid/spoofed objects,
 * validates avatar minimum dimensions (400×400) and the 40 MP decode limit, and generates 128/256/512 square
 * WebP variants with `sharp` (metadata stripped), then deletes the original upload so its EXIF/GPS data never
 * stays public; or validates PDF magic bytes for resumes. A key that is referenced by the profile or settings is
 * never deleted (and an unknown reference state counts as referenced).
 */
export async function processUploadedProfileMedia(
  storage: StorageDriver,
  input: { key: string; kind: "avatar" | "resume"; fileName?: string },
  deps: ProcessProfileMediaDeps,
): Promise<ProcessProfileMediaResult> {
  if (input.kind === "avatar") {
    const image = await processImageUpload(storage, {
      key: input.key,
      maxBytes: MAX_UPLOAD_BYTES,
      maxInputPixels: MAX_AVATAR_INPUT_PIXELS,
      minWidth: MIN_AVATAR_DIMENSION,
      minHeight: MIN_AVATAR_DIMENSION,
      variants: PROFILE_AVATAR_WIDTHS.map((width) => ({ suffix: `-w${width}`, width, fit: "cover" as const })),
      isReferenced: deps.isReferenced,
      messages: {
        tooLarge: "File must be smaller than 10 MB.",
        invalidType: "Please upload a JPG, PNG, WebP, or AVIF image.",
        pixelLimit: `Profile photo must be at most ${MAX_AVATAR_INPUT_PIXELS / 1_000_000} megapixels.`,
        tooSmall: `Profile photo must be at least ${MIN_AVATAR_DIMENSION} × ${MIN_AVATAR_DIMENSION} px.`,
      },
    });
    const variants: ProfileMediaVariant[] = image.variants.map((v) => ({ width: v.width, key: v.key }));

    // Point canonical key at largest generated WebP so `r2ImageLoader` can pick any width cleanly.
    const primaryKey = variants[variants.length - 1]?.key ?? input.key;
    return {
      kind: "avatar",
      key: primaryKey,
      variants,
      width: image.width,
      height: image.height,
    };
  }

  /** Best-effort delete that skips referenced keys; failures are logged, never thrown. */
  const discard = async (key: string): Promise<void> => {
    const referenced = await deps.isReferenced(key).catch(() => true);
    if (referenced) return;
    await storage.delete(key).catch((error: unknown) => {
      console.error("profile media: could not delete object", key, error);
    });
  };
  const reject = async (error: InvalidMediaError): Promise<never> => {
    await discard(input.key);
    throw error;
  };

  const object = await storage.get(input.key);
  if (!object) {
    throw new InvalidMediaError("not_found", "Uploaded file was not found in storage.");
  }

  if (object.body.byteLength === 0 || object.body.byteLength > MAX_UPLOAD_BYTES) {
    return reject(new InvalidMediaError("too_large", "File must be smaller than 10 MB."));
  }

  if (detectMagicBytes(object.body) !== "pdf") {
    return reject(new InvalidMediaError("invalid_type", "Please upload a valid PDF document."));
  }
  return {
    kind: "resume",
    key: input.key,
    fileName: input.fileName || "Resume.pdf",
    sizeBytes: object.body.byteLength,
    uploadedAt: new Date().toISOString(),
  };
}
