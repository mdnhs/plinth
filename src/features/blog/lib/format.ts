/**
 * Pure formatting rules of the blog (BLG-011, BLG-065): words, reading time, dates and meta lines, tag slugs and
 * pagination.
 */

/**
 * The fixed locale of the word counter (BLG-011): never the host's default, so the server (any locale) and the
 * editor in the owner's browser count the same words. ICU's word rules for "en" still segment Bengali, Arabic and
 * CJK text by their own scripts.
 */
export const WORD_COUNT_LOCALE = "en";

const segmenter = new Intl.Segmenter(WORD_COUNT_LOCALE, { granularity: "word" });

/** The locale the word counter resolved to (for the parity test). */
export const wordCountLocale = (): string => segmenter.resolvedOptions().locale;

/**
 * Words of a plain text (BLG-011): word-like segments of `Intl.Segmenter`, so Bengali, Arabic and CJK text count
 * (each CJK word segment is one word) and punctuation does not.
 */
export function countWords(text: string): number {
  let words = 0;
  for (const segment of segmenter.segment(text)) if (segment.isWordLike) words += 1;
  return words;
}

/** 200 words a minute, at least 1 (BLG-011, OD-199). */
export const WORDS_PER_MINUTE = 200;

export function readingMinutes(words: number): number {
  return Math.max(1, Math.ceil(words / WORDS_PER_MINUTE));
}

/** "6 min read" (BLG-011). */
export function readingLabel(minutes: number): string {
  return `${minutes} min read`;
}

/** "Nov 12, 2026" / "Jul 09, 2026" in the site time zone (BLG-011, OD-189). */
export function formatPostDate(date: Date | string, zone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: zone,
  }).format(typeof date === "string" ? new Date(date) : date);
}

/** "09:00" (24-hour) in the site time zone, for scheduled times (BLG-031, BLG-043). */
export function formatPostTime(date: Date | string, zone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZone: zone,
  }).format(typeof date === "string" ? new Date(date) : date);
}

/**
 * The public meta line (BLG-062, BLG-068): two spaces around each dot as drawn, "Nov 12, 2026  ·  6 min read", with
 * the post's topic (its first tag) appended on the post page when given.
 */
export function publicMeta(
  post: { publishedAt: Date | string; readingMinutes: number },
  zone: string,
  topic?: string | null,
): string {
  const parts = [formatPostDate(post.publishedAt, zone), readingLabel(post.readingMinutes)];
  if (topic) parts.push(topic);
  return parts.join("  ·  ");
}

/** The admin meta line (BLG-031): one space around the dot as drawn, "Nov 12, 2026 · 6 min read". */
export function adminMeta(
  post: { publishedAt: Date | string; readingMinutes: number },
  zone: string,
): string {
  return `${formatPostDate(post.publishedAt, zone)} · ${readingLabel(post.readingMinutes)}`;
}

/**
 * The title a post shows in search results (BLG-075, BLG-079, OD-202): its meta title, else "<Title> · <Full name>".
 */
export function effectiveMetaTitle(
  post: { title: string; metaTitle: string },
  fullName: string,
): string {
  const meta = post.metaTitle.trim();
  if (meta) return meta;
  return [post.title.trim(), fullName.trim()].filter(Boolean).join(" · ");
}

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
 * The `?tag=` value of a tag chip (BLG-065, the PRJ-064 category slug rule): `Performance` gives `performance`.
 * Case, Unicode normal form and outer spaces do not count. A tag that is not plain ASCII letters, digits and single
 * spaces gets a stable hash suffix, so `AI & Agents` and a Bengali tag still have URL-safe, distinct slugs.
 */
export function tagSlug(tag: string): string {
  const key = tag.trim().normalize("NFC").toLowerCase();
  if (!key) return "";
  const base = key
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (/^[a-z0-9]+(?: [a-z0-9]+)*$/.test(key)) return base;
  return base ? `${base}-${shortHash(key)}` : `t-${shortHash(key)}`;
}

export type Page<T> = { items: T[]; page: number; pageCount: number };

/**
 * One page of a list (BLG-065): pages count from 1; a page below 1 or not a number shows page 1, a page past the end
 * shows the last page. An empty list is one empty page.
 */
export function paginate<T>(list: readonly T[], page: number, size: number): Page<T> {
  const pageCount = Math.max(1, Math.ceil(list.length / size));
  const wanted = Number.isFinite(page) ? Math.trunc(page) : 1;
  const current = Math.min(pageCount, Math.max(1, wanted));
  return { items: list.slice((current - 1) * size, current * size), page: current, pageCount };
}
