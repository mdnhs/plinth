/** FNV-1a (32 bit) of the UTF-16 code units, base 36: a short, deterministic suffix. */
function shortHash(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36);
}

/**
 * The `?category=` value of a category chip (OD-139): `Web apps` gives `web-apps`. Letter case and outer spaces do
 * not count (`WEB APPS` is the same chip). A category that is not plain ASCII letters, digits and single spaces gets
 * a stable hash suffix, so a non-Latin one (`ওয়েব অ্যাপ` gives `c-<hash>`) still has a URL-safe slug and two distinct
 * categories that would slug alike (`Web apps`, `Web-apps`, `Café`, `Cafe`) keep distinct chips.
 */
export function categorySlug(category: string): string {
  const key = category.trim().toLowerCase();
  if (!key) return "";
  const base = key
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(key)) return base;
  return base ? `${base}-${shortHash(key)}` : `c-${shortHash(key)}`;
}

/**
 * The URL itself when it is an absolute `https:` or `http:` URL, else null: a render-time guard for `liveUrl` and
 * `repoUrl` (validated on write, PRJ-006) so a row written outside the schema can never become a `javascript:` link.
 */
export function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const { protocol } = new URL(url);
    return protocol === "https:" || protocol === "http:" ? url : null;
  } catch {
    return null;
  }
}

/** The host of a live site URL without `www.` (`https://www.skyvoya.com/x` gives `skyvoya.com`), or null. */
export function projectHost(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const host = new URL(url).hostname.replace(/^www\./, "");
    return host || null;
  } catch {
    return null;
  }
}

/** `Lead designer · 2025`: the card's meta line (PRJ-043, PRJ-062); either part may be missing. */
export function projectMeta(project: { role: string; year: number | null }): string {
  return [project.role.trim(), project.year === null ? "" : String(project.year)]
    .filter(Boolean)
    .join(" · ");
}
