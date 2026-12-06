import { adminFetch, type AdminFetchResult } from "@/features/admin-shell/client";
import type { MediaVariant } from "@/server/db/schema";
import { RasterizeSvgError, rasterizeSvgToPng } from "@/shared/lib/rasterize-svg";

/** What one upload kind accepts (checked in the browser before anything is sent, EXP-038). */
export type UploadRule = {
  maxBytes: number;
  /** An SVG is accepted and rasterised to a PNG in the browser before it is sent (logos, OD-94). */
  svg?: boolean;
  /** The message of a file of another type. */
  typeMessage: string;
};

/** A gallery photo: JPG, PNG or WebP up to 5 MB (EXP-010). */
export const PHOTO_MAX_BYTES = 5 * 1024 * 1024;
export const PHOTO_UPLOAD_RULE: UploadRule = {
  maxBytes: PHOTO_MAX_BYTES,
  typeMessage: "Use a JPG, PNG or WebP image",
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
  variants: MediaVariant[];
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

/** `5 MB`: a size limit as the copy prints it (whole megabytes). */
export function formatSizeLimit(bytes: number): string {
  return `${bytes / 1024 / 1024} MB`;
}

const tooLarge = (maxBytes: number): UploadFailure => ({
  kind: "too_large",
  message: `Max ${formatSizeLimit(maxBytes)} — try a smaller file`,
});

/** Checks a file against a rule's type and size before anything is uploaded (EXP-038). */
export function precheckImage(file: File, rule: UploadRule): UploadFailure | null {
  if (rule.svg && isSvgFile(file)) return null;
  if (!RASTER_TYPES.has(file.type)) return { kind: "invalid_type", message: rule.typeMessage };
  if (file.size > rule.maxBytes) return tooLarge(rule.maxBytes);
  return null;
}

export type UploadTarget = {
  rule: UploadRule;
  /** The feature's media process route (`POST { key, kind }`, answers an `UploadedImage`). */
  processUrl: string;
  /** Sent to the process route: which variants to make. */
  kind: string;
};

/**
 * Uploads an image (EXP-010): an accepted SVG is first rasterised to a PNG in the browser (`rasterizeSvgToPng`,
 * OD-94; the SVG itself is never sent), then presigned, PUT to storage (with progress) and processed into WebP
 * variants by the feature's process route.
 */
export async function uploadImage(
  file: File,
  target: UploadTarget,
  onProgress: (ratio: number) => void = () => {},
  deps: UploadDeps = {},
): Promise<UploadResult> {
  const { rule, processUrl, kind } = target;
  const fetcher = deps.fetcher ?? adminFetch;
  const put = deps.put ?? xhrPut;
  const pre = precheckImage(file, rule);
  if (pre) return { ok: false, ...pre };

  let body: File = file;
  if (rule.svg && isSvgFile(file)) {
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
    if (body.size > rule.maxBytes) return { ok: false, ...tooLarge(rule.maxBytes) };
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

  const processed = await fetcher<UploadedImage>(processUrl, {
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
