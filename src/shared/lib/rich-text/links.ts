/**
 * RTE-003: the only hrefs a stored link may carry. `https:`, `http:` and `mailto:` URLs, site-relative
 * paths (`/…`, but not the protocol-relative `//…` or `/\…`, which browsers treat as another host) and
 * fragments (`#…`). Control characters and whitespace inside the value are refused, because browsers strip
 * them before reading the scheme (`java\tscript:`). Returns the trimmed href, or null.
 */
export function sanitizeHref(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const href = value.trim();
  if (href.length === 0 || href.length > 2048) return null;
  if (/[\s\u0000-\u001f\u007f]/.test(href)) return null;
  if (href.startsWith("#")) return href;
  if (href.startsWith("/")) return /^\/[/\\]/.test(href) ? null : href;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.protocol === "mailto:") return href;
  if ((url.protocol === "https:" || url.protocol === "http:") && url.hostname) return href;
  return null;
}

/** Links to another site open in a new tab (RTE-003); site paths, fragments and mailto do not. */
export function isExternalHref(href: string): boolean {
  return /^https?:/i.test(href);
}
