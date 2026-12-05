/**
 * The media base URL images are served from (RTE-004): an `https://` URL with a hostname and no query or
 * fragment (the R2 public bucket URL from site settings), returned as its normalized origin and path, or a
 * same-site path (`/…`, not `//…`; the gallery fixture). Anything else (http:, javascript:, data:,
 * protocol-relative, `https:host`) gives null and images are not rendered.
 */
export function safeMediaBase(base: string | null | undefined): string | null {
  if (typeof base !== "string") return null;
  const value = base.trim();
  if (/\s/.test(value)) return null;
  if (/^\/(?![/\\])/.test(value)) return value.replace(/\/+$/, "") || null;
  if (!/^https:\/\/(?![/\\])/i.test(value) || /[?#]/.test(value)) return null;
  try {
    const url = new URL(value);
    return url.hostname ? `${url.origin}${url.pathname}`.replace(/\/+$/, "") : null;
  } catch {
    return null;
  }
}

/** Public URL of an upload key under a safe base (same encoding as the R2 driver); null without one. */
export function mediaUrl(base: string | null | undefined, key: string): string | null {
  const safe = safeMediaBase(base);
  return safe === null ? null : `${safe}/${key.split("/").map(encodeURIComponent).join("/")}`;
}
