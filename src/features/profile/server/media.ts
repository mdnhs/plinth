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

function stripExt(key: string): string {
  return key.replace(/\.[a-z0-9]+$/i, "");
}

/**
 * Verifies an uploaded R2 object (`PRO-011`, `PRO-012`): deletes invalid/spoofed objects,
 * validates avatar minimum dimensions (400×400) and generates 128/256/512 square WebP variants
 * with `sharp`, or validates PDF magic bytes for resumes.
 */
export async function processUploadedProfileMedia(
  storage: StorageDriver,
  input: { key: string; kind: "avatar" | "resume"; fileName?: string },
): Promise<ProcessProfileMediaResult> {
  const object = await storage.get(input.key);
  if (!object) {
    throw new InvalidMediaError("not_found", "Uploaded file was not found in storage.");
  }

  if (object.body.byteLength === 0 || object.body.byteLength > MAX_UPLOAD_BYTES) {
    await storage.delete(input.key).catch(() => {});
    throw new InvalidMediaError("too_large", "File must be smaller than 10 MB.");
  }

  const detected = detectMagicBytes(object.body);
  if (input.kind === "resume") {
    if (detected !== "pdf") {
      await storage.delete(input.key).catch(() => {});
      throw new InvalidMediaError("invalid_type", "Please upload a valid PDF document.");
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
    await storage.delete(input.key).catch(() => {});
    throw new InvalidMediaError(
      "invalid_type",
      "Please upload a JPG, PNG, WebP, or AVIF image.",
    );
  }

  let metadata: Metadata;
  try {
    metadata = await sharp(object.body).metadata();
  } catch {
    await storage.delete(input.key).catch(() => {});
    throw new InvalidMediaError("corrupt", "Could not read that image. Try another file.");
  }

  const width = metadata.width ?? 0;
  const height = metadata.height ?? 0;
  if (width < MIN_AVATAR_DIMENSION || height < MIN_AVATAR_DIMENSION) {
    await storage.delete(input.key).catch(() => {});
    throw new InvalidMediaError(
      "too_small",
      `Profile photo must be at least ${MIN_AVATAR_DIMENSION} × ${MIN_AVATAR_DIMENSION} px.`,
    );
  }

  const baseKey = stripExt(input.key);
  const variants: ProfileMediaVariant[] = [];

  for (const targetWidth of PROFILE_AVATAR_WIDTHS) {
    const webp = await sharp(object.body)
      .rotate()
      .resize(targetWidth, targetWidth, { fit: "cover", position: "attention" })
      .webp({ quality: 86 })
      .toBuffer();
    const variantKey = `${baseKey}-w${targetWidth}.webp`;
    await storage.put(variantKey, new Uint8Array(webp), "image/webp");
    variants.push({ width: targetWidth, key: variantKey });
  }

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
