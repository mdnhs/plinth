import { cache } from "react";
import {
  registerOverviewSource,
  type OverviewActivityItem,
  type OverviewAttentionItem,
  type OverviewSource,
} from "@/features/admin-shell";
import { relativeTime } from "../lib/admin";
import type { AdminExperienceList, AdminExperienceListItem } from "../schemas/experience";
import { readAdminExperienceList } from "./service";

export type ExperienceOverviewDeps = {
  /** Every role with its draft state (default: the uncached admin list read; the Overview is a dynamic page). */
  readAdminList?: () => Promise<AdminExperienceList>;
  /** The request time for relative dates. */
  now?: () => Date;
};

/** The Figma completeness rule "3 experiences" (ADM-044). */
const ROLES_FOR_CHECK = 3;
/** Activity rows this slice contributes (the card shows a short recent list). */
const ACTIVITY_LIMIT = 5;

const titleOf = (item: AdminExperienceListItem) =>
  [item.role, item.company].filter(Boolean).join(" · ") || "Untitled role";

/** A never-published role, or a live role with a saved draft (EXP-080). */
const isDraft = (item: AdminExperienceListItem) => item.status === "draft" || item.hasDraft;

/**
 * Experience's Overview contribution (EXP-080, ADM-041..ADM-045): published roles and drafts for the stat cards, one
 * attention row per draft (Continue to its editor), publish and draft-save activity from the role timestamps, and
 * the "3 experience roles published" completeness rule. One list read per Overview request.
 */
export function experienceOverviewSource(deps: ExperienceOverviewDeps = {}): OverviewSource {
  const readAdminList = deps.readAdminList ?? (() => readAdminExperienceList());
  const now = deps.now ?? (() => new Date());
  // stats, attention, activity and checklist run for one Overview request: React's per-request cache gives them
  // one read (outside a request, as in unit tests, each call reads).
  const readOnce = cache(readAdminList);
  const items = async () => (await readOnce()).items;

  return {
    id: "experience",
    stats: async () => {
      const all = await items();
      return {
        publishedItems: all.filter((item) => item.status === "published").length,
        drafts: all.filter(isDraft).length,
      };
    },
    attention: async () => {
      const clock = now();
      return (await items()).filter(isDraft).map((item): OverviewAttentionItem => ({
        id: `experience-draft-${item.id}`,
        title:
          item.status === "published"
            ? `${titleOf(item)} has unpublished changes`
            : `${titleOf(item)} is a draft`,
        detail: `Saved ${relativeTime(item.draftUpdatedAt ?? item.updatedAt, clock)}. ${
          item.status === "published"
            ? "Publish to update the live role."
            : "Not on the site until you publish it."
        }`,
        actionLabel: "Continue",
        href: `/admin/experience/${item.id}`,
        icon: "briefcase-01",
      }));
    },
    activity: async () => {
      const clock = now();
      const events = (await items()).flatMap((item) => [
        ...(item.status === "published" && item.publishedAt
          ? [{ item, verb: "published", at: new Date(item.publishedAt) }]
          : []),
        ...(item.hasDraft && item.draftUpdatedAt
          ? [{ item, verb: "saved a draft of", at: new Date(item.draftUpdatedAt) }]
          : []),
      ]);
      return events
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .slice(0, ACTIVITY_LIMIT)
        .map(({ item, verb, at }): OverviewActivityItem => ({
          id: `experience-${verb === "published" ? "published" : "draft"}-${item.id}`,
          actor: "You",
          verb,
          subject: titleOf(item),
          relativeTime: relativeTime(at, clock),
          icon: verb === "published" ? "checkmark-circle-02" : "note-edit",
        }));
    },
    checklist: async () => [
      {
        id: "experience-three-roles",
        label: `${ROLES_FOR_CHECK} experience roles published`,
        done:
          (await items()).filter((item) => item.status === "published").length >= ROLES_FOR_CHECK,
        href: "/admin/experience",
      },
    ],
  };
}

/** Registers the Experience Overview source (EXP-080); called by `registerExperienceHooks`. */
export function registerExperienceOverview(deps: ExperienceOverviewDeps = {}): void {
  registerOverviewSource(experienceOverviewSource(deps));
}
