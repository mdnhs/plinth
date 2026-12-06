/** Largest uploaded share image the detail OG route serves (a 1200x630 WebP is far below this). */
export const SHARE_IMAGE_MAX_BYTES = 2 * 1024 * 1024;
/** How long the detail OG route waits for the uploaded share image before drawing the generated card. */
export const SHARE_IMAGE_TIMEOUT_MS = 3000;

const IMAGE_TYPES = new Set(["image/webp", "image/png", "image/jpeg", "image/avif"]);

export type ShareImageDeps = {
  fetch?: (url: string, init?: RequestInit) => Promise<Response>;
  timeoutMs?: number;
  maxBytes?: number;
};

/**
 * The uploaded share image's bytes and type for a detail page (EXP-075, PRJ-075; shared by the Experience and
 * Projects `opengraph-image` routes, so neither feature imports the other), or null so the caller draws the generated
 * card: bounded by a timeout and a size cap (declared and actual), and only an image type is passed through.
 */
export async function fetchShareImage(
  url: string,
  deps: ShareImageDeps = {},
): Promise<{ type: string; body: Uint8Array } | null> {
  const doFetch = deps.fetch ?? fetch;
  const maxBytes = deps.maxBytes ?? SHARE_IMAGE_MAX_BYTES;
  const signal = AbortSignal.timeout(deps.timeoutMs ?? SHARE_IMAGE_TIMEOUT_MS);
  try {
    const res = await doFetch(url, { signal });
    if (!res.ok || !res.body) return null;
    const type = (res.headers.get("content-type") ?? "").split(";")[0]!.trim().toLowerCase();
    if (!IMAGE_TYPES.has(type)) return null;
    if (Number(res.headers.get("content-length") ?? 0) > maxBytes) return null;
    const chunks: Uint8Array[] = [];
    let size = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxBytes) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      body.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return { type, body };
  } catch {
    return null;
  }
}
