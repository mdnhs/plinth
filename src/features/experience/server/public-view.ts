import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/server/cache";
import { getDb } from "@/server/db/client";
import { formatPeriod } from "../lib/period";
import {
  experienceStats,
  nextRoleOf,
  toTimelineRoles,
  type TimelineRole,
} from "../lib/public-view";
import type { PublicExperience } from "../schemas/experience";
import { readPublishedExperience, readPublishedExperienceBySlug } from "./queries";

export type ExperienceTimelineView = {
  /** Roles shown on the home section and `/experience` (OD-110), with their period line and rail marker. */
  roles: TimelineRole<PublicExperience>[];
  stats: { roles: number; companies: number; since: string };
};

/**
 * The home section and list page data (EXP-061, EXP-063): one cached read tagged `experience` (and `site-settings`
 * for the media base URL). The "(4 mos)" duration of a current role depends on today, so the entry also expires
 * daily (OD-108).
 */
export async function getExperienceTimeline(): Promise<ExperienceTimelineView> {
  "use cache";
  cacheTag(cacheTags.experience, cacheTags.siteSettings);
  cacheLife("days");
  const all = await readPublishedExperience(getDb());
  const roles = toTimelineRoles(all, new Date());
  return { roles, stats: experienceStats(roles) };
}

export type ExperienceDetailView =
  | { kind: "role"; role: PublicExperience; next: { role: PublicExperience; sub: string } | null }
  | { kind: "redirect"; to: string }
  | { kind: "missing" };

/**
 * One detail page (EXP-064, EXP-007, EXP-069): the role when it is published with its details page on, a redirect
 * for an old slug, else missing (404). Cached and tagged like the list.
 */
export async function getExperienceDetail(slug: string): Promise<ExperienceDetailView> {
  "use cache";
  cacheTag(cacheTags.experience, cacheTags.siteSettings);
  cacheLife("days");
  const db = getDb();
  const found = await readPublishedExperienceBySlug(db, slug);
  if (!found) return { kind: "missing" };
  if ("redirectTo" in found) {
    const all = await readPublishedExperience(db);
    const target = all.find((r) => r.slug === found.redirectTo);
    return target?.showDetailsLink
      ? { kind: "redirect", to: found.redirectTo }
      : { kind: "missing" };
  }
  if (!found.showDetailsLink) return { kind: "missing" };
  const next = nextRoleOf(await readPublishedExperience(db), found.slug);
  return {
    kind: "role",
    role: found,
    next: next
      ? {
          role: next,
          sub: `${next.company}  ·  ${formatPeriod(next.startMonth, next.endMonth, next.isCurrent)}`,
        }
      : null,
  };
}

/** Slugs of the prerendered detail pages (EXP-068): published roles with the details page on. */
export async function getExperienceDetailSlugs(): Promise<string[]> {
  "use cache";
  cacheTag(cacheTags.experience);
  cacheLife("days");
  const all = await readPublishedExperience(getDb());
  return all.filter((r) => r.showDetailsLink).map((r) => r.slug);
}
