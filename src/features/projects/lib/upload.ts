import {
  PHOTO_UPLOAD_RULE,
  uploadImage,
  type UploadDeps,
  type UploadResult,
  type UploadRule,
} from "@/features/content-editor/client";

export type ProjectUploadKind = "cover" | "photo" | "og";

/** Size limits of the media pipeline (PRJ-010), checked in the browser before anything is sent. */
export const PROJECT_UPLOAD_MAX_BYTES: Record<ProjectUploadKind, number> = {
  cover: 5 * 1024 * 1024,
  photo: PHOTO_UPLOAD_RULE.maxBytes,
  og: 10 * 1024 * 1024,
};

const RASTER = "Use a JPG, PNG or WebP image";

const RULES: Record<ProjectUploadKind, UploadRule> = {
  cover: { maxBytes: PROJECT_UPLOAD_MAX_BYTES.cover, typeMessage: RASTER },
  photo: PHOTO_UPLOAD_RULE,
  og: { maxBytes: PROJECT_UPLOAD_MAX_BYTES.og, typeMessage: RASTER },
};

/**
 * Uploads a cover, gallery photo or share image (PRJ-010): presign, PUT and `POST /api/admin/projects/media/process`.
 * Raster only (no SVG). The cover's 1600 px minimum width is checked by the process route, whose 400 message
 * ("Use an image at least 1600 px wide") comes back as the failure message.
 */
export function uploadProjectImage(
  file: File,
  kind: ProjectUploadKind,
  onProgress: (ratio: number) => void = () => {},
  deps: UploadDeps = {},
): Promise<UploadResult> {
  return uploadImage(
    file,
    { rule: RULES[kind], processUrl: "/api/admin/projects/media/process", kind },
    onProgress,
    deps,
  );
}
