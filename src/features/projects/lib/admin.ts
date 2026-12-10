import type { ReadinessCheck } from "@/features/content-editor";
import type { ProjectSnapshotRow } from "@/server/db/schema";
import { isEmptyRichText } from "@/shared/lib/rich-text/normalize";
import { relativeTime } from "@/shared/lib/relative-time";
import {
  PROJECT_LIMITS,
  type AdminProjectListItem,
  type ProjectBulkAction,
  type ProjectStatus,
} from "../schemas/project";
import { projectHost } from "./format";
import { homeProjects } from "./visibility";

export { relativeTime };

/** The list tabs (PRJ-030), kept in `?tab=`. */
export const LIST_TABS = ["all", "published", "drafts"] as const;
export type ListTab = (typeof LIST_TABS)[number];

/** The list layouts (PRJ-035, OD-143), kept in `?view=`. */
export const LIST_VIEWS = ["list", "grid"] as const;
export type ListView = (typeof LIST_VIEWS)[number];

export function listCounts(items: readonly AdminProjectListItem[]) {
  const published = items.filter((i) => i.status === "published").length;
  return { all: items.length, published, drafts: items.length - published };
}

/** Tab and search filter (PRJ-030): the search matches the name, the live site host and the stack items. */
export function filterAdminList(
  items: readonly AdminProjectListItem[],
  tab: ListTab,
  query: string,
): AdminProjectListItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (tab === "published" && item.status !== "published") return false;
    if (tab === "drafts" && item.status !== "draft") return false;
    if (!q) return true;
    const { name, liveUrl, stack } = item.editing;
    return (
      name.toLowerCase().includes(q) ||
      (projectHost(liveUrl) ?? "").toLowerCase().includes(q) ||
      stack.some((s) => s.toLowerCase().includes(q))
    );
  });
}

/**
 * The ids with the "On homepage" badge (PRJ-030): the home selection of PRJ-014 over the published projects, read
 * from their committed columns (a saved draft does not move the badge until it is published).
 */
export function homepageIds(items: readonly AdminProjectListItem[]): Set<string> {
  const published = items
    .filter((i) => i.status === "published")
    .map((i) => ({ id: i.id, ...i.published }));
  return new Set(homeProjects(published).map((p) => p.id));
}

/** "Showing 5 of 5 · 4 published, 1 draft. Drafts never appear on the site." (PRJ-030, `94:2370`). */
export function listFootnote(shown: number, counts: ReturnType<typeof listCounts>): string {
  const drafts = `${counts.drafts} ${counts.drafts === 1 ? "draft" : "drafts"}`;
  return `Showing ${shown} of ${counts.all} · ${counts.published} published, ${drafts}. Drafts never appear on the site.`;
}

/** The blocking checks in the order the warning line names them (PRJ-031, OD-145). */
const WARNING_CHECKS: { label: string; missing: (v: ProjectSnapshotRow) => boolean }[] = [
  { label: "cover image", missing: (v) => !v.coverKey },
  { label: "description", missing: (v) => !v.summary.trim() },
  { label: "project name", missing: (v) => !v.name.trim() },
  { label: "role", missing: (v) => !v.role.trim() },
  { label: "year", missing: (v) => v.year === null },
];

/**
 * The draft row's warning (PRJ-031, `94:2334`): a never-published draft that fails a blocking check names the first
 * two ("Missing cover image and description"); null otherwise (the row then shows Edit and More).
 */
export function draftWarning(item: AdminProjectListItem): string | null {
  if (item.status !== "draft" || item.publishedAt !== null) return null;
  const failing = WARNING_CHECKS.filter((c) => c.missing(item.editing)).map((c) => c.label);
  if (failing.length === 0) return null;
  return `Missing ${failing.slice(0, 2).join(" and ")}`;
}

/** The selected rows a bulk action changes (PRJ-033): publish skips live rows without a draft, move skips drafts. */
export function bulkTargets(
  action: ProjectBulkAction,
  selected: readonly AdminProjectListItem[],
): AdminProjectListItem[] {
  if (action === "publish") return selected.filter((i) => i.status === "draft" || i.hasDraft);
  if (action === "unpublish") return selected.filter((i) => i.status === "published");
  return [...selected];
}

export type BulkResult =
  | { id: string; ok: true; version: number | null }
  | {
      id: string;
      ok: false;
      code: "version_conflict" | "not_found" | "validation_failed" | "internal";
    };

const DONE: Record<ProjectBulkAction, string> = {
  publish: "published",
  unpublish: "moved to drafts",
  delete: "deleted",
};

/**
 * The one toast of a bulk answer (PRJ-033, OD-145): "3 published · 1 needs fixes". Every item that is not `ok`
 * (a stale version, a missing row, failing checks or an unexpected `internal` error) counts as a failure; only failing
 * checks read "needs fixes", the rest "failed" ("1 published · 1 needs fixes · 1 failed").
 */
export function bulkToast(
  action: ProjectBulkAction,
  results: readonly BulkResult[],
): { type: "success" | "error"; title: string } {
  const done = results.filter((r) => r.ok).length;
  const failed = results.length - done;
  const head = `${done} ${DONE[action]}`;
  if (failed === 0) return { type: "success", title: head };
  // Only a publish refused for its content "needs fixes"; a server error or a stale version just failed (OD-152).
  const needFixes =
    action === "publish"
      ? results.filter((r) => !r.ok && r.code === "validation_failed").length
      : 0;
  const other = failed - needFixes;
  const parts = [head];
  if (needFixes > 0) parts.push(`${needFixes} ${needFixes === 1 ? "needs" : "need"} fixes`);
  if (other > 0) parts.push(`${other} failed`);
  return { type: "error", title: parts.join(" · ") };
}

/** The edit header meta (PRJ-037). */
export function statusMeta(
  status: ProjectStatus,
  publishedAt: Date | string | null,
  now: Date,
): string {
  if (status === "published") {
    return `Live on the site · last published ${publishedAt ? relativeTime(publishedAt, now) : "just now"}`;
  }
  return publishedAt
    ? `Draft · last published ${relativeTime(publishedAt, now)}`
    : "Draft · never published";
}

const TRACKED: readonly (keyof ProjectSnapshotRow)[] = [
  "slug",
  "name",
  "role",
  "category",
  "year",
  "liveUrl",
  "repoUrl",
  "featured",
  "coverKey",
  "coverPattern",
  "summary",
  "impact",
  "details",
  "stack",
  "gallery",
  "metaTitle",
  "metaDescription",
  "ogImageKey",
  "showOnHomepage",
  "showCaseStudy",
];

/** Edited fields for "Unsaved changes · N fields edited" (PRJ-044); cover variants count with the cover. */
export function countDirtyFields(
  current: ProjectSnapshotRow,
  baseline: ProjectSnapshotRow,
): number {
  return TRACKED.filter((key) => JSON.stringify(current[key]) !== JSON.stringify(baseline[key]))
    .length;
}

/**
 * The form value after the server answered (PRJ-044, as EXP-042/EXP-043): fields the owner has not touched since
 * `base` take the server's value; fields edited meanwhile keep the local value.
 */
export function keepLocalEdits(
  current: ProjectSnapshotRow,
  base: ProjectSnapshotRow,
  incoming: ProjectSnapshotRow,
): ProjectSnapshotRow {
  const out = { ...incoming };
  for (const key of Object.keys(incoming) as (keyof ProjectSnapshotRow)[]) {
    if (JSON.stringify(current[key]) !== JSON.stringify(base[key])) {
      (out as Record<string, unknown>)[key] = current[key];
    }
  }
  return out;
}

/** Ready to publish (PRJ-043): the PRJ-004 checks first; stack, case study and captions are advisory. */
export function readinessChecks(value: ProjectSnapshotRow): ReadinessCheck[] {
  const summaryLength = value.summary.trim().length;
  const captioned = value.gallery.filter((photo) => photo.caption.trim().length > 0).length;
  return [
    {
      id: "basics",
      label: "Name, role and year",
      met: Boolean(value.name.trim() && value.role.trim() && value.year !== null),
    },
    {
      id: "summary",
      label: `Summary fits in 2 lines (${summaryLength}/${PROJECT_LIMITS.summary})`,
      met: summaryLength > 0 && summaryLength <= PROJECT_LIMITS.summary,
    },
    { id: "cover", label: "Cover image uploaded", met: Boolean(value.coverKey) },
    { id: "stack", label: "At least 3 stack items", met: value.stack.length >= 3 },
    { id: "details", label: "Case study written", met: !isEmptyRichText(value.details) },
    {
      id: "captions",
      label: `Gallery captions (${captioned} of ${value.gallery.length}) — optional`,
      met: captioned === value.gallery.length,
      optional: true,
    },
  ];
}

/** Up to 3 stack items of the other projects, not on this one, matching what is typed (PRJ-007, PRJ-039). */
export function stackSuggestions(
  pool: readonly string[],
  current: readonly string[],
  typed: string,
): string[] {
  const have = new Set(current.map((s) => s.toLowerCase()));
  const q = typed.trim().toLowerCase();
  const out: string[] = [];
  for (const item of pool) {
    const folded = item.toLowerCase();
    if (have.has(folded)) continue;
    if (q && !folded.includes(q)) continue;
    have.add(folded);
    out.push(item);
    if (out.length === 3) break;
  }
  return out;
}

/**
 * The meta title placeholder (PRJ-041): `<Name> — <summary up to its first , . ; or dash> · <Full name>`, cut to
 * 60 characters with an ellipsis.
 */
export function metaTitlePlaceholder(name: string, summary: string, fullName: string): string {
  const clause = summary
    .trim()
    .split(/[,.;]|\s[—–-]\s/)[0]!
    .trim();
  const head = [name.trim(), clause].filter(Boolean).join(" — ");
  const text = [head, fullName.trim()].filter(Boolean).join(" · ");
  const max = PROJECT_LIMITS.metaTitle;
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}
