import { cache } from "react";
import {
  registerOverviewSource,
  type OverviewActivityItem,
  type OverviewSource,
} from "@/features/admin-shell";
import { relativeTime } from "@/shared/lib/relative-time";
import { visibleEducation } from "../lib/visibility";
import type { AdminEducation, AdminEducationList } from "../schemas/education";
import { readAdminEducationList } from "./service";

export type EducationOverviewDeps = {
  /** Every entry, shown or hidden (default: the uncached admin list read; the Overview is a dynamic page). */
  readAdminList?: () => Promise<AdminEducationList>;
  /** The request time for relative dates. */
  now?: () => Date;
};

/** Activity rows this slice contributes (the card shows a short recent list). */
const ACTIVITY_LIMIT = 5;

const titleOf = (entry: AdminEducation) => entry.degree.trim() || "Untitled entry";

/**
 * Education's Overview contribution (EDU-077, OD-170): visible entries are published items and hidden entries are
 * drafts (counted through the one visibility rule, EDU-008); "You saved <Degree>" activity from `updatedAt`, newest
 * first. No attention rows and no completeness rule (none drawn). One list read per Overview request.
 */
export function educationOverviewSource(deps: EducationOverviewDeps = {}): OverviewSource {
  const readAdminList = deps.readAdminList ?? (() => readAdminEducationList());
  const now = deps.now ?? (() => new Date());
  // stats and activity run for one Overview request: React's per-request cache gives them one read (outside a
  // request, as in unit tests, each call reads).
  const readOnce = cache(readAdminList);
  const items = async () => (await readOnce()).items;

  return {
    id: "education",
    stats: async () => {
      const all = await items();
      const published = visibleEducation(all).length;
      return { publishedItems: published, drafts: all.length - published };
    },
    activity: async () => {
      const clock = now();
      return [...(await items())]
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .slice(0, ACTIVITY_LIMIT)
        .map((entry): OverviewActivityItem => ({
          id: `education-saved-${entry.id}`,
          actor: "You",
          verb: "saved",
          subject: titleOf(entry),
          relativeTime: relativeTime(new Date(entry.updatedAt), clock),
          icon: "note-edit",
        }));
    },
  };
}

/** Registers the Education Overview source (EDU-077); called by `registerEducationHooks`. */
export function registerEducationOverview(deps: EducationOverviewDeps = {}): void {
  registerOverviewSource(educationOverviewSource(deps));
}
