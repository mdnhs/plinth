import {
  getStorage,
  processImageUpload,
  type ImageVariantSpec,
  type StorageDriver,
} from "@/features/storage";
import { getDb } from "@/server/db/client";
import type { ExperienceMediaVariant } from "@/server/db/schema";
import { isExperienceUploadKeyReferenced } from "./queries";

export type ExperienceMediaKind = "photo" | "logo" | "og";

/** Upload size limits (EXP-010). An SVG logo is rasterised to PNG in the browser and counts as a raster logo. */
export const EXPERIENCE_MEDIA_MAX_BYTES = {
  photo: 5 * 1024 * 1024,
  logo: 5 * 1024 * 1024,
  og: 10 * 1024 * 1024,
} as const satisfies Record<ExperienceMediaKind, number>;

/**
 * Variant shapes (EXP-011); `uploadKeySchema` accepts exactly these suffixes. Logos are contained in their square
 * with transparent padding (controller ruling, Task 4): a wide or tall logo is never cut.
 */
const VARIANTS: Record<ExperienceMediaKind, readonly ImageVariantSpec[]> = {
  photo: [480, 960, 1600].map((width) => ({ suffix: `-w${width}`, width, fit: "inside" as const })),
  logo: [128, 256].map((width) => ({ suffix: `-w${width}`, width, height: width, fit: "contain" as const })),
  og: [{ suffix: "-og", width: 1200, height: 630, fit: "cover" }],
};

const INVALID_TYPE: Record<ExperienceMediaKind, string> = {
  photo: "Please upload a JPG, PNG or WebP image.",
  logo: "Please upload an SVG, PNG, JPG or WebP logo.",
  og: "Please upload a JPG, PNG or WebP image.",
};

export type ExperienceMediaResult = {
  kind: ExperienceMediaKind;
  /** The largest variant: what a stored `key` field points at. */
  key: string;
  variants: ExperienceMediaVariant[];
  /** The decoded source size. */
  width: number;
  height: number;
};

export type ExperienceMediaDeps = {
  storage?: StorageDriver;
  /** True when a role, the profile or settings store the key; such a key is never deleted. */
  isReferenced?: (key: string) => Promise<boolean>;
};

/**
 * Verifies and converts an uploaded gallery photo, company logo or share image (EXP-010, EXP-011) into WebP
 * variants and deletes the original. Raster uploads only: an SVG logo is rasterised to PNG in the admin browser
 * (`rasterizeSvgToPng`, OD-94), so the server never parses SVG. Throws `InvalidMediaError` (400 `invalid_media`) after deleting the object, and
 * `StorageNotConfiguredError` (409) when storage is not set up.
 */
export async function processExperienceMedia(
  input: { key: string; kind: ExperienceMediaKind },
  deps: ExperienceMediaDeps = {},
): Promise<ExperienceMediaResult> {
  const storage = deps.storage ?? (await getStorage());
  const isReferenced =
    deps.isReferenced ?? ((key: string) => isExperienceUploadKeyReferenced(getDb(), key));
  const maxBytes = EXPERIENCE_MEDIA_MAX_BYTES[input.kind];
  const image = await processImageUpload(storage, {
    key: input.key,
    maxBytes,
    variants: VARIANTS[input.kind],
    isReferenced,
    messages: {
      tooLarge: `File must be smaller than ${maxBytes / 1024 / 1024} MB.`,
      invalidType: INVALID_TYPE[input.kind],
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
