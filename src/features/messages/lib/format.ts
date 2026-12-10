import type { MessageSource, SocialPlatform } from "@/server/db/schema";
import type { LetsTalkParts } from "./visibility";

const segmenter = new Intl.Segmenter(undefined, { granularity: "grapheme" });

/** The grapheme clusters of `value` (a Bengali conjunct, an emoji with modifiers or a flag stays whole). */
export function graphemes(value: string): string[] {
  return Array.from(segmenter.segment(value), (part) => part.segment);
}

/**
 * Avatar initials (MSG-009): the first grapheme of the first and of the last word (one for a one-word name),
 * upper-cased where the script has case (Latin, Greek, Cyrillic); Bengali and CJK keep whole graphemes.
 */
export function senderInitials(name: string): string {
  const words = name.trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return "";
  const first = graphemes(words[0]!)[0] ?? "";
  const last = words.length > 1 ? (graphemes(words[words.length - 1]!)[0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** The four inbox avatar tints (MSG-009, OD-256), as the `Avatar` `tint` prop names them. */
export const SENDER_TINTS = ["brand", "blue", "muted", "warning"] as const;
export type SenderTint = (typeof SENDER_TINTS)[number];

/** A stable tint per message (MSG-009): FNV-1a of the id over the four tints. */
export function senderTint(id: string): SenderTint {
  let hash = 0x811c9dc5;
  for (let i = 0; i < id.length; i += 1) {
    hash ^= id.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return SENDER_TINTS[hash % SENDER_TINTS.length]!;
}

/**
 * The preview line (MSG-009): the first non-empty line with whitespace collapsed, cut at a grapheme boundary with
 * "…" so it is at most `max` graphemes.
 */
export function firstLine(body: string, max: number): string {
  const line =
    body
      .split(/\r\n?|\n/u)
      .map((part) => part.replace(/\s+/gu, " ").trim())
      .find(Boolean) ?? "";
  const parts = graphemes(line);
  if (parts.length <= max) return line;
  if (max <= 1) return "…".slice(0, Math.max(0, max));
  return `${parts
    .slice(0, max - 1)
    .join("")
    .trimEnd()}…`;
}

type DateParts = { year: number; month: number; day: number; hour: string; minute: string };

const partFormatters = new Map<string, Intl.DateTimeFormat>();

/** The calendar date and the 24-hour time of `date` in `timeZone`. */
function zoned(date: Date, timeZone: string): DateParts {
  let format = partFormatters.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-GB", {
      timeZone,
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    partFormatters.set(timeZone, format);
  }
  const value = (type: string) =>
    format.formatToParts(date).find((part) => part.type === type)?.value ?? "0";
  return {
    year: Number(value("year")),
    month: Number(value("month")),
    day: Number(value("day")),
    hour: value("hour"),
    minute: value("minute"),
  };
}

/** Whole calendar days from `date` to `now` in the zone (0 today, 1 yesterday; negative for a future date). */
function dayDiff(date: DateParts, now: DateParts): number {
  const day = (p: DateParts) => Date.UTC(p.year, p.month - 1, p.day) / 86_400_000;
  return day(now) - day(date);
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const clock = (p: DateParts) => `${p.hour}:${p.minute}`;
const monthDay = (p: DateParts) => `${MONTHS[p.month - 1]} ${p.day}`;
const weekday = (p: DateParts) =>
  WEEKDAYS[new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()]!;

/**
 * The list time (MSG-009, OD-257; 24-hour clock as drawn): "10:24" today, "Yesterday", the weekday within the last
 * seven days, "Nov 14" earlier this year, "Nov 14, 2025" before. A date after `now` (clock skew) reads as today.
 */
export function inboxTime(date: Date, now: Date, timeZone: string): string {
  const at = zoned(date, timeZone);
  const today = zoned(now, timeZone);
  const days = dayDiff(at, today);
  if (days <= 0) return clock(at);
  if (days === 1) return "Yesterday";
  if (days < 7) return weekday(at);
  if (at.year === today.year) return monthDay(at);
  return `${monthDay(at)}, ${at.year}`;
}

/**
 * The detail "Received" value (MSG-009): "Today, 10:24", "Yesterday, 18:02", "Nov 14, 10:24" (with the year,
 * "Nov 14, 2025, 10:24", when it is not this year).
 */
export function receivedLabel(date: Date, now: Date, timeZone: string): string {
  const at = zoned(date, timeZone);
  const today = zoned(now, timeZone);
  const days = dayDiff(at, today);
  if (days <= 0) return `Today, ${clock(at)}`;
  if (days === 1) return `Yesterday, ${clock(at)}`;
  if (at.year === today.year) return `${monthDay(at)}, ${clock(at)}`;
  return `${monthDay(at)}, ${at.year}, ${clock(at)}`;
}

/** Where a message came from (MSG-009, OD-249). */
export function viaLabel(source: MessageSource): string {
  return source === "page" ? "Contact page" : "Let’s Talk form";
}

/**
 * The Connect handle (MSG-009): "@" + the last path segment for GitHub, LinkedIn, Facebook and X; the host without
 * `www.` for a website (and for a profile URL without a path).
 */
export function socialHandle(link: { platform: SocialPlatform; url: string }): string {
  let url: URL;
  try {
    url = new URL(link.url);
  } catch {
    return link.url;
  }
  const host = url.hostname.replace(/^www\./iu, "");
  if (link.platform === "website" || link.platform === "email") return host;
  const segment = url.pathname.split("/").filter(Boolean).pop();
  if (!segment) return host;
  let decoded = segment;
  try {
    decoded = decodeURIComponent(segment);
  } catch {
    // A malformed escape: keep the raw segment.
  }
  return `@${decoded.replace(/^@/u, "")}`;
}

/** "1 unread message" / "N unread messages" (MSG-009, MSG-085). */
export function unreadLabel(count: number): string {
  return count === 1 ? "1 unread message" : `${count} unread messages`;
}

/**
 * The Sections row meta (MSG-087): the shown parts "Email", "3-step form", "socials" joined with ", " and the first
 * letter capitalised; "Nothing to show yet" when no part shows.
 */
export function letsTalkSummary(parts: LetsTalkParts): string {
  const shown = [
    parts.directInbox && "email",
    parts.form && "3-step form",
    parts.connect && "socials",
  ].filter((part): part is string => Boolean(part));
  if (shown.length === 0) return "Nothing to show yet";
  const text = shown.join(", ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}
