import { formatDuration, formatPeriod } from "./period";

/** The public role fields the timeline and detail pages need (a subset of `PublicExperience`). */
export type PublicRoleLike = {
  slug: string;
  role: string;
  company: string;
  location: string;
  startMonth: string;
  endMonth: string | null;
  isCurrent: boolean;
  showOnHomepage: boolean;
  showDetailsLink: boolean;
};

const sameCompany = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** `Aug 2026 – Present (4 mos)  ·  Lisbon, Portugal` (EXP-062, OD-108); the location part only when set. */
export function periodLine(role: PublicRoleLike, now: Date): string {
  const period = `${formatPeriod(role.startMonth, role.endMonth, role.isCurrent)} (${formatDuration(
    role.startMonth,
    role.endMonth,
    role.isCurrent,
    now,
  )})`;
  return role.location ? `${period}  ·  ${role.location}` : period;
}

/** Rail marker per role (OD-96): a hollow dot when the role directly above is at the same company. */
export function railKinds(roles: readonly Pick<PublicRoleLike, "company">[]): ("logo" | "dot")[] {
  return roles.map((r, i) =>
    i > 0 && sameCompany(roles[i - 1]!.company, r.company) ? "dot" : "logo",
  );
}

/** First four skills shown, the rest behind "+N" (OD-112). */
export function splitTags(skills: readonly string[]): { shown: string[]; hidden: string[] } {
  return { shown: skills.slice(0, 4), hidden: skills.slice(4) };
}

/** ROLES / COMPANIES / SINCE of the list page header, from the shown roles (EXP-063). */
export function experienceStats(roles: readonly PublicRoleLike[]): {
  roles: number;
  companies: number;
  since: string;
} {
  const companies = new Set(roles.map((r) => r.company.trim().toLowerCase()));
  const since = roles.reduce<string | null>(
    (min, r) => (min === null || r.startMonth < min ? r.startMonth : min),
    null,
  );
  return { roles: roles.length, companies: companies.size, since: since ? since.slice(0, 4) : "" };
}

export type TimelineRole<T extends PublicRoleLike = PublicRoleLike> = T & {
  periodLine: string;
  rail: "logo" | "dot";
  /** `/experience/<slug>` when the details page exists (EXP-069), else undefined. */
  detailsHref: string | undefined;
};

/** The roles of the home section and `/experience` (EXP-069: homepage off hides a role from both). */
export function toTimelineRoles<T extends PublicRoleLike>(
  roles: readonly T[],
  now: Date,
): TimelineRole<T>[] {
  const shown = roles.filter((r) => r.showOnHomepage);
  const rails = railKinds(shown);
  return shown.map((r, i) => ({
    ...r,
    periodLine: periodLine(r, now),
    rail: rails[i]!,
    detailsHref: r.showDetailsLink ? `/experience/${r.slug}` : undefined,
  }));
}

/** The next role in public order that has a details page (EXP-064, EXP-069), or null after the last. */
export function nextRoleOf<T extends PublicRoleLike>(roles: readonly T[], slug: string): T | null {
  const index = roles.findIndex((r) => r.slug === slug);
  if (index < 0) return null;
  return roles.slice(index + 1).find((r) => r.showDetailsLink) ?? null;
}

/**
 * Detail gallery tiles (EXP-065, OD-105): photo indexes for the large row and the small row; with more than six
 * photos the last small tile carries "+N VIEW ALL" (N = photos not drawn as tiles) and opens photo 7.
 */
export function galleryTiles(count: number): {
  large: number[];
  small: number[];
  more: { count: number; open: number } | null;
} {
  const indexes = Array.from({ length: Math.min(count, 6) }, (_, i) => i);
  return {
    large: indexes.slice(0, 2),
    small: indexes.slice(2),
    more: count > 6 ? { count: count - 6, open: 6 } : null,
  };
}

/** `?photo=<1..N>` to a 0-based index; anything else is ignored (EXP-066). */
export function parsePhotoParam(value: string | null | undefined, count: number): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return n >= 1 && n <= count ? n - 1 : null;
}
