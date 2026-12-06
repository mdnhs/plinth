/** `Web apps` gives `web-apps`: the `?category=` value of a category chip (OD-139). */
export function categorySlug(category: string): string {
  return category
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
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
