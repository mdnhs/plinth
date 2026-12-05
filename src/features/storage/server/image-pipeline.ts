import sharp, { type Metadata } from "sharp";
import type { StorageDriver } from "./driver";

/** Why an uploaded object was refused (400 `invalid_media`); the object is deleted unless it is referenced. */
export class InvalidMediaError extends Error {
  constructor(
    public readonly reason: "not_found" | "too_large" | "invalid_type" | "too_small" | "corrupt",
    message: string,
  ) {
    super(message);
    this.name = "InvalidMediaError";
  }
}

export type DetectedFileType = "jpeg" | "png" | "webp" | "avif" | "pdf";

/**
 * Inspects magic bytes so spoofed MIME types or scriptable files are caught (`PRO-011`, `EXP-010`). SVG has no
 * magic bytes and is never accepted: the server does not parse or rasterise SVG (OD-94: the admin browser does).
 */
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

/** Largest bitmap the pipeline decodes: 40 megapixels, so a small file cannot expand into a huge bitmap. */
export const MAX_IMAGE_INPUT_PIXELS = 40_000_000;
/** Longest time one variant may take to render. */
export const SHARP_TIMEOUT_SECONDS = 15;

export type ImageVariantSpec = {
  /** Appended to the original key without its extension, e.g. `-w480` gives `<base>-w480.webp`. */
  suffix: string;
  width: number;
  /** For `cover` and `contain`; `inside` variants are width-bounded and keep the aspect ratio. */
  height?: number;
  /**
   * `cover` crops to exactly width x height; `contain` fits the whole image into width x height and pads the rest
   * with transparency (nothing is cut, e.g. a wide logo); `inside` scales down to the width and never upscales.
   */
  fit: "cover" | "contain" | "inside";
};

export type ProcessedImageVariant = { key: string; width: number; height: number };

export type ProcessImageOptions = {
  key: string;
  maxBytes: number;
  variants: readonly ImageVariantSpec[];
  /** True when the key is stored by any record: such a key is never deleted (an unknown state counts as true). */
  isReferenced: (key: string) => Promise<boolean>;
  minWidth?: number;
  minHeight?: number;
  maxInputPixels?: number;
  messages: {
    tooLarge: string;
    invalidType: string;
    pixelLimit: string;
    tooSmall?: string;
  };
};

export type ProcessedImage = {
  variants: ProcessedImageVariant[];
  /** The decoded source size. */
  width: number;
  height: number;
};

function stripExt(key: string): string {
  return key.replace(/\.[a-z0-9]+$/i, "");
}

/**
 * Generic upload-to-WebP pipeline (PRO-011, PRO-012, EXP-010, EXP-011). Reads the uploaded object, checks size,
 * magic bytes and the decode pixel limit, writes each WebP variant (metadata stripped by the re-encode), then deletes
 * the original so its EXIF/GPS data never stays public. Any failure deletes what was written and the original.
 * A referenced key is never deleted. Only JPEG, PNG, WebP and AVIF are decoded; anything else (SVG included) is
 * `invalid_type` before sharp sees it.
 */
export async function processImageUpload(
  storage: StorageDriver,
  options: ProcessImageOptions,
): Promise<ProcessedImage> {
  const maxPixels = options.maxInputPixels ?? MAX_IMAGE_INPUT_PIXELS;

  /** Best-effort delete that skips referenced keys; failures are logged, never thrown. */
  const discard = async (key: string): Promise<void> => {
    const referenced = await options.isReferenced(key).catch(() => true);
    if (referenced) return;
    await storage.delete(key).catch((error: unknown) => {
      console.error("media: could not delete object", key, error);
    });
  };
  const reject = async (error: InvalidMediaError): Promise<never> => {
    await discard(options.key);
    throw error;
  };

  const object = await storage.get(options.key);
  if (!object) {
    throw new InvalidMediaError("not_found", "Uploaded file was not found in storage.");
  }
  const bytes = object.body;
  if (bytes.byteLength === 0 || bytes.byteLength > options.maxBytes) {
    return reject(new InvalidMediaError("too_large", options.messages.tooLarge));
  }

  const detected = detectMagicBytes(bytes);
  if (!detected || detected === "pdf") {
    return reject(new InvalidMediaError("invalid_type", options.messages.invalidType));
  }
  const decodeOptions = { limitInputPixels: maxPixels };

  let metadata: Metadata;
  try {
    // Reads the header only; the pixel limit is checked before decoding.
    metadata = await sharp(bytes).metadata();
  } catch (error) {
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      return reject(new InvalidMediaError("too_large", options.messages.pixelLimit));
    }
    return reject(new InvalidMediaError("corrupt", "Could not read that image. Try another file."));
  }
  const oriented = metadata.autoOrient ?? metadata;
  const width = oriented.width ?? 0;
  const height = oriented.height ?? 0;
  if (width * height > maxPixels) {
    return reject(new InvalidMediaError("too_large", options.messages.pixelLimit));
  }
  if (
    (options.minWidth && width < options.minWidth) ||
    (options.minHeight && height < options.minHeight)
  ) {
    return reject(new InvalidMediaError("too_small", options.messages.tooSmall ?? options.messages.tooLarge));
  }

  const baseKey = stripExt(options.key);
  const variants: ProcessedImageVariant[] = [];
  try {
    for (const spec of options.variants) {
      // A bounded render time: a pathological image cannot hold a worker forever.
      const pipeline = sharp(bytes, decodeOptions).timeout({ seconds: SHARP_TIMEOUT_SECONDS }).rotate();
      const resized =
        spec.fit === "cover"
          ? pipeline.resize(spec.width, spec.height ?? spec.width, { fit: "cover", position: "attention" })
          : spec.fit === "contain"
            ? pipeline.resize(spec.width, spec.height ?? spec.width, {
                fit: "contain",
                background: { r: 0, g: 0, b: 0, alpha: 0 },
              })
            : pipeline.resize({ width: spec.width, withoutEnlargement: true });
      const { data, info } = await resized.webp({ quality: 86 }).toBuffer({ resolveWithObject: true });
      const variantKey = `${baseKey}${spec.suffix}.webp`;
      await storage.put(variantKey, new Uint8Array(data), "image/webp");
      variants.push({ key: variantKey, width: info.width, height: info.height });
    }
  } catch (error) {
    // Partial failure: remove what was written and the original, so nothing half-processed stays public.
    for (const variant of variants) await discard(variant.key);
    await discard(options.key);
    if (error instanceof Error && /pixel limit/i.test(error.message)) {
      throw new InvalidMediaError("too_large", options.messages.pixelLimit);
    }
    throw error;
  }

  // The variants carry no metadata (`.rotate()` + re-encode); the original (EXIF/GPS) is not kept.
  await discard(options.key);
  return { variants, width, height };
}
