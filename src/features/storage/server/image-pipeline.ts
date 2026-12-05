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

/** Inspects magic bytes so spoofed MIME types or scriptable files (e.g. SVG) are caught (`PRO-011`, `EXP-010`). */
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
/** An SVG is markup; it is refused above this size before it is parsed (matches the presign cap). */
export const MAX_SVG_BYTES = 1024 * 1024;

/**
 * Why an SVG is refused before it is rasterised (EXP-010), or null when it is a plain self-contained drawing.
 * The rasteriser (librsvg) runs no script and loads nothing from the network, but the pipeline is stricter: no
 * DTD or entities (expansion bombs), no script, event handler, `foreignObject` or stylesheet import, and no
 * reference to anything outside the document (`href`, `xlink:href`, `src` or `url(...)` must point at `#id`).
 */
export function svgRejection(text: string): string | null {
  const body = text.replace(/^\uFEFF/, "");
  // A plain `<!DOCTYPE svg PUBLIC …>` (editor exports) is allowed and removed before rasterising; an internal
  // subset or an entity is not.
  if (/<!ENTITY/i.test(body) || /<!DOCTYPE[^>]*\[/i.test(body)) return "DTD or entity";
  if (!/^\s*(?:<\?xml[^>]*\?>\s*)?(?:(?:<!--[\s\S]*?-->|<!DOCTYPE[^>[]*>)\s*)*<svg[\s>]/i.test(body)) {
    return "not an SVG document";
  }
  if (/<\?xml-stylesheet/i.test(body)) return "external stylesheet";
  if (/<\s*(?:[a-z0-9_-]+:)?(?:script|foreignObject|iframe|embed|object)\b/i.test(body)) {
    return "script or embedded content";
  }
  if (/[\s"'/]on[a-z]+\s*=/i.test(body)) return "event handler";
  if (/@import/i.test(body)) return "stylesheet import";
  for (const match of body.matchAll(/(?:^|[\s"'])(?:[a-z0-9_-]+:)?(?:href|src)\s*=\s*(["'])(.*?)\1/gis)) {
    if (!/^\s*#/.test(match[2] ?? "")) return "external reference";
  }
  for (const match of body.matchAll(/url\(\s*(["']?)(.*?)\1\s*\)/gis)) {
    if (!/^\s*#/.test(match[2] ?? "")) return "external reference";
  }
  return null;
}

export type ImageVariantSpec = {
  /** Appended to the original key without its extension, e.g. `-w480` gives `<base>-w480.webp`. */
  suffix: string;
  width: number;
  /** For `cover` crops; `inside` variants are width-bounded and keep the aspect ratio. */
  height?: number;
  /** `cover` crops to exactly width x height; `inside` scales down to the width and never upscales. */
  fit: "cover" | "inside";
};

export type ProcessedImageVariant = { key: string; width: number; height: number };

export type ProcessImageOptions = {
  key: string;
  maxBytes: number;
  variants: readonly ImageVariantSpec[];
  /** True when the key is stored by any record: such a key is never deleted (an unknown state counts as true). */
  isReferenced: (key: string) => Promise<boolean>;
  /** Accept an SVG upload (its key ends in `.svg`) and rasterise it; otherwise an SVG is `invalid_type`. */
  allowSvg?: boolean;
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
  /** The decoded (or rasterised) source size. */
  width: number;
  height: number;
};

function stripExt(key: string): string {
  return key.replace(/\.[a-z0-9]+$/i, "");
}

const isSvgKey = (key: string) => /\.svg$/i.test(key);

/**
 * Generic upload-to-WebP pipeline (PRO-011, PRO-012, EXP-010, EXP-011). Reads the uploaded object, checks size,
 * magic bytes and the decode pixel limit, writes each WebP variant (metadata stripped by the re-encode), then deletes
 * the original so its EXIF/GPS data never stays public. Any failure deletes what was written and the original.
 * A referenced key is never deleted. An SVG (only when `allowSvg`) is rasterised with the same pixel limit, and the
 * SVG object is always deleted, on success or failure, so raw SVG is never kept.
 */
export async function processImageUpload(
  storage: StorageDriver,
  options: ProcessImageOptions,
): Promise<ProcessedImage> {
  const maxPixels = options.maxInputPixels ?? MAX_IMAGE_INPUT_PIXELS;
  const svgUpload = isSvgKey(options.key);

  /** Best-effort delete that skips referenced keys; failures are logged, never thrown. */
  const discard = async (key: string): Promise<void> => {
    // An SVG key is never storable (`uploadKeySchema`), so it is deleted without asking.
    const referenced = isSvgKey(key) ? false : await options.isReferenced(key).catch(() => true);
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
  let bytes = object.body;
  if (bytes.byteLength === 0 || bytes.byteLength > options.maxBytes) {
    return reject(new InvalidMediaError("too_large", options.messages.tooLarge));
  }

  let decodeOptions: { limitInputPixels: number; density?: number } = { limitInputPixels: maxPixels };
  if (svgUpload) {
    if (!options.allowSvg) {
      return reject(new InvalidMediaError("invalid_type", options.messages.invalidType));
    }
    if (bytes.byteLength > MAX_SVG_BYTES) {
      return reject(new InvalidMediaError("too_large", options.messages.tooLarge));
    }
    let text: string;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    } catch {
      return reject(new InvalidMediaError("invalid_type", options.messages.invalidType));
    }
    if (svgRejection(text) !== null) {
      return reject(new InvalidMediaError("invalid_type", options.messages.invalidType));
    }
    bytes = new TextEncoder().encode(text.replace(/<!DOCTYPE[^>[]*>/gi, ""));
    // Render the drawing large enough for the biggest variant, within the pixel limit.
    let base: Metadata;
    try {
      base = await sharp(bytes, { limitInputPixels: maxPixels }).metadata();
    } catch (error) {
      const pixels = error instanceof Error && /pixel limit/i.test(error.message);
      return reject(
        pixels
          ? new InvalidMediaError("too_large", options.messages.pixelLimit)
          : new InvalidMediaError("invalid_type", options.messages.invalidType),
      );
    }
    if (base.format !== "svg" || !base.width || !base.height) {
      return reject(new InvalidMediaError("invalid_type", options.messages.invalidType));
    }
    const target = Math.max(...options.variants.map((v) => Math.max(v.width, v.height ?? 0)));
    const wanted = (72 * target) / Math.min(base.width, base.height);
    const ceiling = 72 * Math.sqrt(maxPixels / (base.width * base.height));
    decodeOptions = { limitInputPixels: maxPixels, density: Math.max(1, Math.min(wanted, ceiling, 72 * 64)) };
  } else {
    const detected = detectMagicBytes(bytes);
    if (!detected || detected === "pdf") {
      return reject(new InvalidMediaError("invalid_type", options.messages.invalidType));
    }
  }

  let metadata: Metadata;
  try {
    // Reads the header only (an SVG is parsed at the chosen density); the pixel limit is checked before decoding.
    metadata = await sharp(bytes, svgUpload ? decodeOptions : {}).metadata();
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
      const pipeline = sharp(bytes, decodeOptions).rotate();
      const resized =
        spec.fit === "cover"
          ? pipeline.resize(spec.width, spec.height ?? spec.width, { fit: "cover", position: "attention" })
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
    if (svgUpload) {
      throw new InvalidMediaError("invalid_type", options.messages.invalidType);
    }
    throw error;
  }

  // The variants carry no metadata (`.rotate()` + re-encode); the original (EXIF/GPS, or raw SVG) is not kept.
  await discard(options.key);
  return { variants, width, height };
}
