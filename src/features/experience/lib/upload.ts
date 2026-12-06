import {
  PHOTO_UPLOAD_RULE,
  precheckImage,
  uploadImage,
  type UploadDeps,
  type UploadFailure,
  type UploadResult,
  type UploadRule,
} from "@/features/content-editor/client";

export {
  formatMegabytes,
  isSvgFile,
  type UploadDeps,
  type UploadedImage,
  type UploadFailure,
  type UploadResult,
} from "@/features/content-editor/client";

export type ExperienceUploadKind = "photo" | "logo" | "og";

/** Size limits of the media pipeline (EXP-010); checked before anything is sent. */
export const UPLOAD_MAX_BYTES: Record<ExperienceUploadKind, number> = {
  photo: PHOTO_UPLOAD_RULE.maxBytes,
  logo: 5 * 1024 * 1024,
  og: 10 * 1024 * 1024,
};

const RULES: Record<ExperienceUploadKind, UploadRule> = {
  photo: PHOTO_UPLOAD_RULE,
  logo: {
    maxBytes: UPLOAD_MAX_BYTES.logo,
    svg: true,
    typeMessage: "Use an SVG, PNG, JPG or WebP logo",
  },
  og: { maxBytes: UPLOAD_MAX_BYTES.og, typeMessage: "Use a JPG, PNG or WebP image" },
};

/** Checks a file against the kind's type and size rules before anything is uploaded (EXP-038). */
export function precheckUpload(file: File, kind: ExperienceUploadKind): UploadFailure | null {
  return precheckImage(file, RULES[kind]);
}

/**
 * Uploads a gallery photo, logo or share image (EXP-010): an SVG logo is first rasterised to a PNG in the browser
 * (`rasterizeSvgToPng`, OD-94; the SVG itself is never sent), then presigned, PUT to storage (with progress) and
 * processed into WebP variants.
 */
export async function uploadExperienceImage(
  file: File,
  kind: ExperienceUploadKind,
  onProgress: (ratio: number) => void = () => {},
  deps: UploadDeps = {},
): Promise<UploadResult> {
  return uploadImage(
    file,
    { rule: RULES[kind], processUrl: "/api/admin/experience/media/process", kind },
    onProgress,
    deps,
  );
}
