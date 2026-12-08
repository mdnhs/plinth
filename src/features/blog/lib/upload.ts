import {
  PHOTO_UPLOAD_RULE,
  uploadImage,
  type UploadDeps,
  type UploadResult,
  type UploadRule,
} from "@/features/content-editor/client";

export type BlogUploadKind = "cover" | "inline" | "og";

/** Size limits of the blog media pipeline (BLG-013), checked in the browser before anything is sent. */
export const BLOG_UPLOAD_MAX_BYTES: Record<BlogUploadKind, number> = {
  cover: 5 * 1024 * 1024,
  inline: PHOTO_UPLOAD_RULE.maxBytes,
  og: 10 * 1024 * 1024,
};

const RASTER = "Use a JPG, PNG or WebP image";

const RULES: Record<BlogUploadKind, UploadRule> = {
  cover: { maxBytes: BLOG_UPLOAD_MAX_BYTES.cover, typeMessage: RASTER },
  inline: { maxBytes: BLOG_UPLOAD_MAX_BYTES.inline, typeMessage: RASTER },
  og: { maxBytes: BLOG_UPLOAD_MAX_BYTES.og, typeMessage: RASTER },
};

/**
 * Uploads a cover, an inline body image or the share image (BLG-013): presign, PUT and
 * `POST /api/admin/blog/media/process`. Raster only. The cover's 1200 px minimum comes back as the route's message.
 */
export function uploadBlogImage(
  file: File,
  kind: BlogUploadKind,
  onProgress: (ratio: number) => void = () => {},
  deps: UploadDeps = {},
): Promise<UploadResult> {
  return uploadImage(
    file,
    { rule: RULES[kind], processUrl: "/api/admin/blog/media/process", kind },
    onProgress,
    deps,
  );
}

/**
 * "paste a link" (BLG-037, OD-204): an `https:` image URL is fetched by the browser and uploaded like a file, never
 * hot-linked. Null when the address is not https, cannot be fetched (CORS) or is not an image.
 */
export async function fileFromImageUrl(
  url: string,
  fetcher: typeof fetch = globalThis.fetch,
): Promise<File | null> {
  let parsed: URL;
  try {
    parsed = new URL(url.trim());
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;
  try {
    const res = await fetcher(parsed.toString());
    if (!res.ok) return null;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/")) return null;
    const name = parsed.pathname.split("/").pop() || "image";
    return new File([blob], name, { type: blob.type });
  } catch {
    return null;
  }
}
