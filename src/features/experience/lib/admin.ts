import type { ExperienceSnapshotRow } from "@/server/db/schema";
import { isEmptyRichText } from "@/shared/lib/rich-text/normalize";
import {
  EXPERIENCE_LIMITS,
  type AdminExperienceListItem,
  type ExperienceStatus,
} from "../schemas/experience";

/** The list tabs (EXP-030), kept in `?tab=`. */
export const LIST_TABS = ["all", "published", "drafts"] as const;
export type ListTab = (typeof LIST_TABS)[number];

const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;

/** "just now", "3 hours ago", "2 days ago", "3 weeks ago", "4 months ago", "1 year ago" (EXP-030 Updated). */
export function relativeTime(date: Date | string, now: Date): string {
  const seconds = Math.max(0, (now.getTime() - new Date(date).getTime()) / 1000);
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return "just now";
  if (minutes < 60) return plural(minutes, "minute");
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return plural(hours, "hour");
  const days = Math.floor(hours / 24);
  if (days < 7) return plural(days, "day");
  if (days < 30) return plural(Math.floor(days / 7), "week");
  if (days < 365) return plural(Math.floor(days / 30), "month");
  return plural(Math.floor(days / 365), "year");
}

export function listCounts(items: readonly AdminExperienceListItem[]) {
  const published = items.filter((i) => i.status === "published").length;
  return { all: items.length, published, drafts: items.length - published };
}

/** Tab and search filter (EXP-030): the search matches the role or the company, case-insensitive. */
export function filterAdminList(
  items: readonly AdminExperienceListItem[],
  tab: ListTab,
  query: string,
): AdminExperienceListItem[] {
  const q = query.trim().toLowerCase();
  return items.filter((item) => {
    if (tab === "published" && item.status !== "published") return false;
    if (tab === "drafts" && item.status !== "draft") return false;
    if (!q) return true;
    return item.role.toLowerCase().includes(q) || item.company.toLowerCase().includes(q);
  });
}

/** The edit header meta (EXP-034). */
export function statusMeta(
  status: ExperienceStatus,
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

const TRACKED: readonly (keyof ExperienceSnapshotRow)[] = [
  "slug",
  "role",
  "company",
  "location",
  "employmentType",
  "startMonth",
  "endMonth",
  "isCurrent",
  "logoKey",
  "summary",
  "details",
  "skills",
  "gallery",
  "metaTitle",
  "metaDescription",
  "ogImageKey",
  "showOnHomepage",
  "showDetailsLink",
];

/** Edited fields for "Unsaved changes · N fields edited" (EXP-042); logo variants count with the logo. */
export function countDirtyFields(
  current: ExperienceSnapshotRow,
  baseline: ExperienceSnapshotRow,
): number {
  return TRACKED.filter((key) => JSON.stringify(current[key]) !== JSON.stringify(baseline[key]))
    .length;
}

/**
 * The form value after the server answered (EXP-042, EXP-043): every field the owner has not touched since `base`
 * (what was sent, or the baseline before a reload) takes the server's value; fields edited meanwhile (typing or an
 * upload finishing during the save) keep the local value.
 */
export function keepLocalEdits(
  current: ExperienceSnapshotRow,
  base: ExperienceSnapshotRow,
  incoming: ExperienceSnapshotRow,
): ExperienceSnapshotRow {
  const out = { ...incoming };
  for (const key of Object.keys(incoming) as (keyof ExperienceSnapshotRow)[]) {
    if (JSON.stringify(current[key]) !== JSON.stringify(base[key])) {
      (out as Record<string, unknown>)[key] = current[key];
    }
  }
  return out;
}

export type ReadinessCheck = { id: string; label: string; met: boolean; optional?: boolean };

/** Ready to publish (EXP-041, OD-101): the first two block publishing, the rest are advisory. */
export function readinessChecks(value: ExperienceSnapshotRow): ReadinessCheck[] {
  const summaryLength = value.summary.trim().length;
  const captioned = value.gallery.filter((photo) => photo.caption.trim().length > 0).length;
  return [
    {
      id: "basics",
      label: "Role, company and start date",
      met: Boolean(value.role.trim() && value.company.trim() && value.startMonth),
    },
    {
      id: "summary",
      label: `Summary fits in 2 lines (${summaryLength}/${EXPERIENCE_LIMITS.summary})`,
      met: summaryLength > 0 && summaryLength <= EXPERIENCE_LIMITS.summary,
    },
    { id: "logo", label: "Company logo uploaded", met: Boolean(value.logoKey) },
    { id: "skills", label: "At least 3 skills", met: value.skills.length >= 3 },
    { id: "details", label: "Details written", met: !isEmptyRichText(value.details) },
    {
      id: "captions",
      label: `Gallery captions (${captioned} of ${value.gallery.length}) — optional`,
      met: captioned === value.gallery.length,
      optional: true,
    },
  ];
}

/** Up to 3 skills used on other roles and not on this one, matching what is typed (OD-97). */
export function skillSuggestions(
  pool: readonly string[],
  current: readonly string[],
  typed: string,
): string[] {
  const have = new Set(current.map((s) => s.toLowerCase()));
  const q = typed.trim().toLowerCase();
  const seen = new Set<string>();
  const out: string[] = [];
  for (const skill of pool) {
    const folded = skill.toLowerCase();
    if (have.has(folded) || seen.has(folded)) continue;
    if (q && !folded.includes(q)) continue;
    seen.add(folded);
    out.push(skill);
    if (out.length === 3) break;
  }
  return out;
}

/** `<Role> at <Company> · <Full name>` (EXP-039), the meta title placeholder. */
export function metaTitlePlaceholder(role: string, company: string, fullName: string): string {
  const head = [role.trim(), company.trim()].filter(Boolean).join(" at ");
  return [head, fullName.trim()].filter(Boolean).join(" · ");
}
