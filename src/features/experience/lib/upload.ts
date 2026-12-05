import { adminFetch, type AdminFetchResult } from "@/features/admin-shell/client";
import type { ExperienceMediaVariant } from "@/server/db/schema";
import { RasterizeSvgError, rasterizeSvgToPng } from "@/shared/lib/rasterize-svg";

export type ExperienceUploadKind = "photo" | "logo" | "og";

/** Size limits of the media pipeline (EXP-010); checked before anything is sent. */
export const UPLOAD_MAX_BYTES: Record<ExperienceUploadKind, number> = {
  photo: 5 * 1024 * 1024,
  logo: 5 * 1024 * 1024,
  og: 10 * 1024 * 1024,
};

const RASTER_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

export function isSvgFile(file: File): boolean {
  return file.type === "image/svg+xml" || /\.svg$/i.test(file.name);
}

/** `8.2 MB` (one decimal, the Error tile copy of `152:6644`). */
export function formatMegabytes(bytes: number): string {
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export type UploadedImage = {
  key: string;
  variants: ExperienceMediaVariant[];
  width: number;
  height: number;
};

export type UploadFailure =
  /** Checked in the browser: nothing was sent (EXP-038, OD-107). */
  | { kind: "too_large"; message: string }
  | { kind: "invalid_type"; message: string }
  /** The SVG logo could not be rasterised (EXP-010): `code` is the `RasterizeSvgError` code. */
  | { kind: "svg"; code: RasterizeSvgError["code"]; message: string }
  | { kind: "storage_not_configured"; message: string }
  /** Network or server failure: the same file can be retried. */
  | { kind: "failed"; message: string; result?: Extract<AdminFetchResult<unknown>, { ok: false }> };

export type UploadResult = { ok: true; image: UploadedImage } | ({ ok: false } & UploadFailure);

export type UploadDeps = {
  rasterize?: (file: File) => Promise<File>;
  fetcher?: typeof adminFetch;
  /** PUT with progress (default: XMLHttpRequest). Resolves the HTTP status. */
  put?: (
    url: string,
    headers: Record<string, string>,
    body: Blob,
    onProgress: (ratio: number) => void,
  ) => Promise<number>;
};

function xhrPut(
  url: string,
  headers: Record<string, string>,
  body: Blob,
  onProgress: (ratio: number) => void,
): Promise<number> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    for (const [name, value] of Object.entries(headers)) xhr.setRequestHeader(name, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => resolve(xhr.status);
    xhr.onerror = () => reject(new Error("network"));
    xhr.send(body);
  });
}

/** Checks a file against the kind's type and size rules before anything is uploaded (EXP-038). */
export function precheckUpload(file: File, kind: ExperienceUploadKind): UploadFailure | null {
  if (kind === "logo" && isSvgFile(file)) return null;
  if (!RASTER_TYPES.has(file.type)) {
    return {
      kind: "invalid_type",
      message:
        kind === "logo" ? "Use an SVG, PNG, JPG or WebP logo" : "Use a JPG, PNG or WebP image",
    };
  }
  const max = UPLOAD_MAX_BYTES[kind];
  if (file.size > max) {
    return { kind: "too_large", message: `Max ${max / 1024 / 1024} MB — try a smaller file` };
  }
  return null;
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
  const fetcher = deps.fetcher ?? adminFetch;
  const put = deps.put ?? xhrPut;
  const pre = precheckUpload(file, kind);
  if (pre) return { ok: false, ...pre };

  let body: File = file;
  if (kind === "logo" && isSvgFile(file)) {
    try {
      body = await (deps.rasterize ?? ((f: File) => rasterizeSvgToPng(f)))(file);
    } catch (error) {
      if (error instanceof RasterizeSvgError)
        return { ok: false, kind: "svg", code: error.code, message: error.message };
      return {
        ok: false,
        kind: "svg",
        code: "encode_failed",
        message: "This SVG could not be converted. Upload a PNG instead.",
      };
    }
    if (body.size > UPLOAD_MAX_BYTES.logo) {
      return { ok: false, kind: "too_large", message: "Max 5 MB — try a smaller file" };
    }
  }

  const presign = await fetcher<{ key: string; url: string; headers: Record<string, string> }>(
    "/api/admin/storage/presign",
    { method: "POST", json: { contentType: body.type, size: body.size } },
  );
  if (!presign.ok) return failure(presign);

  try {
    const status = await put(presign.data.url, presign.data.headers, body, onProgress);
    if (status < 200 || status >= 300) {
      return {
        ok: false,
        kind: "failed",
        message: `Upload failed · storage refused the file (${status})`,
      };
    }
  } catch {
    // The browser reports a blocked CORS preflight as a network error, so this is the only case that names CORS.
    return {
      ok: false,
      kind: "failed",
      message: "Upload failed · check your connection or the bucket CORS rule",
    };
  }
  onProgress(1);

  const processed = await fetcher<UploadedImage>("/api/admin/experience/media/process", {
    method: "POST",
    json: { key: presign.data.key, kind },
  });
  if (!processed.ok) return failure(processed);
  return { ok: true, image: processed.data };
}

function failure(result: Extract<AdminFetchResult<unknown>, { ok: false }>): UploadResult {
  if (result.kind === "error" && result.code === "storage_not_configured") {
    return { ok: false, kind: "storage_not_configured", message: "Storage isn't configured yet." };
  }
  if (result.kind === "error" && result.code === "invalid_media") {
    return { ok: false, kind: "invalid_type", message: result.message };
  }
  return { ok: false, kind: "failed", message: "Upload failed · try again", result };
}
