import sharp, { type Metadata } from "sharp";
import { MAX_UPLOAD_BYTES, type StorageDriver } from "@/features/storage";
import type { ProfileMediaVariant } from "@/server/db/schema";
import { PROFILE_AVATAR_WIDTHS } from "@/shared/lib/r2-image-loader";

export class InvalidMediaError extends Error {
  constructor(
    public readonly reason:
      | "not_found"
      | "too_large"
      | "invalid_type"
      | "too_small"
      | "corrupt",
    message: string,
  ) {
    super(message);
    this.name = "InvalidMediaError";
  }
}

export type DetectedFileType = "jpeg" | "png" | "webp" | "avif" | "pdf";

/** Inspects magic bytes so spoofed MIME types or scriptable files (e.g. SVG) are caught (`PRO-011`). */
export function detectMagicBytes(bytes: Uint8Array): DetectedFileType | null {
  if (bytes.length < 5) return null;
  // %PDF-
  if (
    bytes[0] === 0x25 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x44 &&
    bytes[3] === 0x46 &&
    bytes[4] === 0x2d
  ) {
    return "pdf";
  }
  // JPEG FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }
  // PNG 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }
  // WebP: RIFF....WEBP
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }
  // AVIF ISOBMFF: ....ftypavif / ....ftypavis
  if (
    bytes.length >= 12 &&
    bytes[4] === 0x66 &&
    bytes[5] === 0x74 &&
    bytes[6] === 0x79 &&
    bytes[7] === 0x70 &&
    bytes[8] === 0x61 &&
    bytes[9] === 0x76 &&
    bytes[10] === 0x69
  ) {
    return "avif";
  }
  return null;
}

export const MIN_AVATAR_DIMENSION = 400;
/** Largest avatar the pipeline decodes (`PRO-011`): 40 megapixels, so a small file cannot expand into a huge bitmap. */
export const MAX_AVATAR_INPUT_PIXELS = 40_000_000;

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

function stripExt(key: string): string {
  return key.replace(/\.[a-z0-9]+$/i, "");
}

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

  const detected = detectMagicBytes(object.body);
  if (input.kind === "resume") {
    if (detected !== "pdf") {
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

  if (!detected || detected === "pdf") {
    return reject(
      new InvalidMediaError("invalid_type", "Please upload a JPG, PNG, WebP, or AVIF image."),
    );
  }

  const decode = () => sharp(object.body, { limitInputPixels: MAX_AVATAR_INPUT_PIXELS });
  let metadata: Metadata;
  try {
    // Reads the header only; the pixel limit is checked below before any full decode.
    metadata = await sharp(object.body).metadata();
  } catch {
    return reject(new InvalidMediaError("corrupt", "Could not read that image. Try another file."));
  }

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (width * height > MAX_AVATAR_INPUT_PIXELS) {
    return reject(
      new InvalidMediaError(
        "too_large",
        `Profile photo must be at most ${MAX_AVATAR_INPUT_PIXELS / 1_000_000} megapixels.`,
      ),
    );
  }
  if (width < MIN_AVATAR_DIMENSION || height < MIN_AVATAR_DIMENSION) {
    return reject(
      new InvalidMediaError(
        "too_small",
        `Profile photo must be at least ${MIN_AVATAR_DIMENSION} × ${MIN_AVATAR_DIMENSION} px.`,
      ),
    );
  }

  const baseKey = stripExt(input.key);
  const variants: ProfileMediaVariant[] = [];
  try {
    for (const targetWidth of PROFILE_AVATAR_WIDTHS) {
      const webp = await decode()
        .rotate()
        .resize(targetWidth, targetWidth, { fit: "cover", position: "attention" })
        .webp({ quality: 86 })
        .toBuffer();
      const variantKey = `${baseKey}-w${targetWidth}.webp`;
      await storage.put(variantKey, new Uint8Array(webp), "image/webp");
      variants.push({ width: targetWidth, key: variantKey });
    }
  } catch (error) {
    // Partial failure: remove what was written and the original, so nothing half-processed stays public.
    for (const variant of variants) await discard(variant.key);
    await discard(input.key);
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      throw new InvalidMediaError("too_large", "Profile photo is too large to process.");
    }
    throw error;
  }

  // The variants carry no metadata (`.rotate()` + re-encode); the original (EXIF/GPS) is not kept.
  await discard(input.key);

  // Point canonical key at largest generated WebP so `r2ImageLoader` can pick any width cleanly.
  const primaryKey = variants[variants.length - 1]?.key ?? input.key;
  return {
    kind: "avatar",
    key: primaryKey,
    variants,
    width,
    height,
  };
}
