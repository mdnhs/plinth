/** Splits a name at its first run of whitespace: "María José García" gives ["María", "José García"]. */
function splitFirstSpace(value: string): string[] {
  const trimmed = value.trim();
  if (trimmed === "") return [];
  const match = /\s+/.exec(trimmed);
  if (!match) return [trimmed];
  return [trimmed.slice(0, match.index), trimmed.slice(match.index + match[0].length)];
}

/**
 * The footer wordmark lines (PGS-009, OD-214): the override split at its line break, else the full name split at the
 * first space ("Ada Lovelace" gives ["Ada", "Lovelace"], "Cher" gives ["Cher"]), else the site title the same way.
 * Empty when all three are empty.
 */
export function wordmarkLines(
  override: string | null | undefined,
  fullName: string | null | undefined,
  siteTitle: string | null | undefined,
): string[] {
  const lines = (override ?? "")
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line !== "");
  if (lines.length > 0) return lines.length > 2 ? [lines[0]!, lines.slice(1).join(" ")] : lines;
  const name = splitFirstSpace(fullName ?? "");
  if (name.length > 0) return name;
  return splitFirstSpace(siteTitle ?? "");
}

/**
 * The footer copyright (PGS-009, PGS-065): "© 2026 Ada Lovelace." with no second full stop when the holder ends with
 * one; "© 2026" without a holder.
 */
export function copyrightLine(holder: string | null | undefined, year: number): string {
  const name = (holder ?? "").trim();
  if (name === "") return `© ${year}`;
  return `© ${year} ${name}${name.endsWith(".") ? "" : "."}`;
}

const dateFormat = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  year: "numeric",
  timeZone: "UTC",
});

/** "Last updated · Nov 24, 2026" (PGS-009, PGS-090): the date of the last content change, in UTC. */
export function lastUpdatedLabel(date: Date | string): string {
  return `Last updated · ${dateFormat.format(typeof date === "string" ? new Date(date) : date)}`;
}

/** The SEO Pages card status of a page row (PGS-009, PGS-101, by the SEO-026 rules). */
export type PageSeoStatus = "good" | "no_description" | "title_too_long" | "hidden";

/**
 * The SEO card status (PGS-009): "hidden" while the page is not public or "In Google" is off, then
 * "no_description" while the effective description (`metaDescription` or the intro) is empty, then
 * "title_too_long" while the effective title (`metaTitle` or the title) is over 60 characters, else "good".
 */
export function seoStatus(page: {
  title: string;
  intro: string;
  metaTitle: string | null;
  metaDescription: string | null;
  indexed: boolean;
  public: boolean;
}): PageSeoStatus {
  if (!page.public || !page.indexed) return "hidden";
  if (effectiveDescription(page) === "") return "no_description";
  if ([...effectiveTitle(page)].length > 60) return "title_too_long";
  return "good";
}

/** The title search engines see (PGS-101): the meta title, else the page title. */
export function effectiveTitle(page: { title: string; metaTitle: string | null }): string {
  return (page.metaTitle ?? "").trim() || page.title.trim();
}

/** The description search engines see (PGS-101, PGS-102): the meta description, else the intro. */
export function effectiveDescription(page: {
  intro: string;
  metaDescription: string | null;
}): string {
  return (page.metaDescription ?? "").trim() || page.intro.trim();
}
