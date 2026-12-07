/**
 * Pure rules of the blog admin (BLG-030..BLG-046): list row copy, the editor's form state (dirty tracking, client
 * validation from the shared schema, the draft payload), the slug rule, the save status line and the time zone
 * arithmetic of the schedule popover. Client-safe: no server module.
 */
import type { BlogPostSnapshotRow } from "@/server/db/schema";
import { sameJson } from "@/shared/lib/rich-text/equal";
import { toPlainText } from "@/shared/lib/rich-text/plain-text";
import { relativeTime } from "@/shared/lib/relative-time";
import {
  BLOG_LIMITS,
  blockingIssues,
  postDraftSchema,
  postSlugSchema,
  type AdminPostListItem,
  type AdminTab,
} from "../schemas/post";
import { generateSlug, UNTITLED_SLUG } from "../server/slug";
import { adminMeta, countWords, formatPostDate, formatPostTime, readingLabel } from "./format";

export type EditorValue = BlogPostSnapshotRow;

/** The admin tabs in the drawn order (`98:3197`). */
export const ADMIN_TABS = ["all", "published", "scheduled", "drafts"] as const;

/** One row's meta line (BLG-031): public date, scheduled time or the relative edit time, then the reading time. */
export function listRowMeta(item: AdminPostListItem, now: Date, zone: string): string {
  const reading = readingLabel(item.readingMinutes);
  if (item.status === "scheduled" && item.scheduledAt) {
    const at = item.scheduledAt;
    return `Scheduled for ${formatPostDate(at, zone)} · ${formatPostTime(at, zone)} · ${reading}`;
  }
  if (item.status === "published" && item.publishedAt) {
    return adminMeta({ publishedAt: item.publishedAt, readingMinutes: item.readingMinutes }, zone);
  }
  return `Edited ${relativeTime(item.draftUpdatedAt ?? item.updatedAt, now)} · ${reading}`;
}

/** The mobile actions sheet's subtitle `Status · date` (BLG-051): the public date, the schedule or the edit time. */
export function mobileSheetSubtitle(item: AdminPostListItem, now: Date, zone: string): string {
  if (item.status === "scheduled" && item.scheduledAt) {
    const at = item.scheduledAt;
    return `Scheduled · ${formatPostDate(at, zone)} · ${formatPostTime(at, zone)}`;
  }
  if (item.status === "published" && item.publishedAt) {
    return `Published · ${formatPostDate(item.publishedAt, zone)}`;
  }
  return `Draft · Edited ${relativeTime(item.draftUpdatedAt ?? item.updatedAt, now)}`;
}

/** "Continue writing →" for a never-published draft, else Edit and More (BLG-031). */
export function listRowAction(item: Pick<AdminPostListItem, "status" | "everPublished">) {
  return item.status === "draft" && !item.everPublished ? "continue" : "edit";
}

/** "Unpublished changes" under the badge of a public or scheduled post with a saved draft (BLG-031). */
export function listRowCaption(item: Pick<AdminPostListItem, "status" | "hasDraft">) {
  return item.status !== "draft" && item.hasDraft ? "Unpublished changes" : null;
}

/** The empty states of the list (BLG-034). */
export function emptyListCopy(
  tab: AdminTab,
  query: string,
  total: number,
): { title: string; description?: string; firstRun: boolean } {
  if (total === 0 && !query.trim()) {
    return {
      title: "No posts yet",
      description:
        "Write your first post — a title, a short excerpt and a few paragraphs are enough to publish.",
      firstRun: true,
    };
  }
  if (query.trim()) return { title: `No posts match “${query.trim()}”`, firstRun: false };
  const titles: Record<AdminTab, string> = {
    all: "No posts yet",
    published: "No published posts",
    scheduled: "No scheduled posts",
    drafts: "No drafts",
  };
  return { title: titles[tab], firstRun: false };
}

/** What the status line shows (BLG-041). */
export type SaveStatus =
  | { kind: "idle" }
  | { kind: "dirty" }
  | { kind: "saving" }
  | { kind: "saved"; savedAt: Date; words: number }
  | { kind: "offline" }
  | { kind: "error" }
  | { kind: "conflict" }
  | { kind: "too_large" };

/** "12 seconds ago" under a minute, then the shared relative time (BLG-041). */
export function savedAgo(savedAt: Date, now: Date): string {
  const seconds = Math.floor((now.getTime() - savedAt.getTime()) / 1000);
  if (seconds < 1) return "just now";
  if (seconds < 60) return `${seconds} ${seconds === 1 ? "second" : "seconds"} ago`;
  return relativeTime(savedAt, now);
}

export const wordsLabel = (words: number) => `${words} ${words === 1 ? "word" : "words"}`;

/** The status line's text (BLG-041); the error line's Retry and the conflict's Reload are buttons beside it. */
export function saveStatusLine(status: SaveStatus, now: Date): string {
  switch (status.kind) {
    case "saving":
      return "Saving…";
    case "saved":
      return `Draft saved · ${savedAgo(status.savedAt, now)} · ${wordsLabel(status.words)}`;
    case "offline":
      return "Unsaved changes · offline";
    case "error":
      return "Couldn't save";
    case "conflict":
      return "Not saved · changed in another tab";
    case "too_large":
      return "This post is too large to save";
    case "dirty":
      return "Unsaved changes";
    default:
      return "";
  }
}

/** Words of a body as the server counts them (BLG-011). */
export function bodyWords(body: EditorValue["body"]): number {
  return countWords(toPlainText(body, BLOG_LIMITS.bodyChars * 2));
}

/** The blocking problems of a publish or schedule, by field, in the drawn order (BLG-042, BLG-045). */
export function publishProblems(value: EditorValue, words: number): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of blockingIssues(value, words)) {
    const key = String(issue.path[0]);
    if (!out[key]) out[key] = issue.message;
  }
  return out;
}

const fieldOf = (path: readonly PropertyKey[]) => String(path[0] ?? "");

/** Client validation from the shared schema (BLG-009): the first message per field. */
export function draftFieldErrors(value: EditorValue): Record<string, string> {
  const parsed = postDraftSchema.safeParse(value);
  if (parsed.success) return {};
  const out: Record<string, string> = {};
  for (const issue of parsed.error.issues) {
    const key = fieldOf(issue.path);
    if (key && !out[key]) out[key] = issue.message;
  }
  return out;
}

/**
 * The body of a draft save (BLG-041): the editor value, but while the typed slug is not a valid slug the last saved
 * one is sent, so the text still saves (the slug field shows its error).
 */
export function toDraftPayload(value: EditorValue, lastValidSlug: string): EditorValue {
  const slug = postSlugSchema.safeParse(value.slug).success ? value.slug : lastValidSlug;
  return { ...value, slug };
}

/** The slug a title gives (BLG-010); the server adds `-2`, `-3` on a collision. */
export function slugForTitle(title: string): string {
  return generateSlug(title.trim() || UNTITLED_SLUG, new Set());
}

/**
 * Whether the slug still follows the title (BLG-010, OD-195): only for a never-published post whose slug is the
 * title's slug (or its server-suffixed form, or the `untitled` placeholder).
 */
export function followsTitle(
  value: Pick<EditorValue, "slug" | "title">,
  everPublished: boolean,
): boolean {
  if (everPublished) return false;
  const base = slugForTitle(value.title);
  const suffixed = (root: string) =>
    value.slug === root || new RegExp(`^${root}-\\d+$`).test(value.slug);
  return suffixed(base) || suffixed(UNTITLED_SLUG);
}

/** Fields changed between two snapshots (the leave dialog's count, BLG-041). */
export function changedFields(value: EditorValue, baseline: EditorValue): number {
  let count = 0;
  for (const key of Object.keys(value) as (keyof EditorValue)[]) {
    if (!sameJson(value[key], baseline[key])) count += 1;
  }
  return count;
}

/**
 * Takes a save answer without wiping what the owner changed while it was in flight: a field that differs from what
 * was sent keeps the local value, every other field takes the server's (a suffixed slug, normalised text).
 */
export function keepLocalEdits(
  prev: EditorValue,
  sent: EditorValue,
  saved: EditorValue,
): EditorValue {
  const out = { ...saved };
  for (const key of Object.keys(prev) as (keyof EditorValue)[]) {
    if (!sameJson(prev[key], sent[key])) (out as Record<string, unknown>)[key] = prev[key];
  }
  return out;
}

/** Wall-clock parts of an instant in a zone. */
function partsIn(date: Date, zone: string) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** `{ date: "2026-12-12", time: "09:00" }` of an instant in the site zone (BLG-043). */
export function zonedParts(iso: string | Date, zone: string): { date: string; time: string } {
  const p = partsIn(new Date(iso), zone);
  return {
    date: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
    time: `${pad(p.hour)}:${pad(p.minute)}`,
  };
}

/**
 * The instant of a wall-clock date and time in the site zone (BLG-043, OD-189), as an ISO string; null for an
 * impossible date. Two passes so a DST change between the guess and the answer is taken into account.
 */
export function zonedInstant(date: string, time: string, zone: string): string | null {
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  const t = /^(\d{2}):(\d{2})$/.exec(time);
  if (!d || !t) return null;
  const [y, m, day, h, min] = [d[1], d[2], d[3], t[1], t[2]].map(Number) as number[];
  const wall = Date.UTC(y!, m! - 1, day!, h!, min!);
  const check = new Date(wall);
  if (check.getUTCMonth() !== m! - 1 || check.getUTCDate() !== day! || h! > 23 || min! > 59) {
    return null;
  }
  const offsetAt = (instant: number) => {
    const p = partsIn(new Date(instant), zone);
    return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - instant;
  };
  let instant = wall - offsetAt(wall);
  instant = wall - offsetAt(instant);
  return new Date(instant).toISOString();
}

/** "00:00" … "23:45": the time input's 15-minute steps (BLG-043). */
export function timeSteps(): string[] {
  const steps: string[] = [];
  for (let minutes = 0; minutes < 24 * 60; minutes += 15) {
    steps.push(`${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`);
  }
  return steps;
}

/** "Dec 12, 2026 · 09:00" in the site zone. */
export const dateTimeLabel = (iso: string | Date, zone: string) =>
  `${formatPostDate(iso, zone)} · ${formatPostTime(iso, zone)}`;

/** The schedule success toast (BLG-043). */
export const scheduledToast = (iso: string | Date, zone: string) =>
  `Post scheduled for ${dateTimeLabel(iso, zone)}`;

/** The Publish date field's value (BLG-039). */
export function publishDateLabel(publishDate: string | null, zone: string): string {
  return publishDate ? dateTimeLabel(publishDate, zone) : "When I click Publish";
}
