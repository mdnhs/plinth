import { cache } from "react";
import {
  registerOverviewSource,
  type OverviewActivityItem,
  type OverviewAttentionItem,
  type OverviewSource,
} from "@/features/admin-shell";
import { relativeTime } from "@/shared/lib/relative-time";
import type { AdminProjectList, AdminProjectListItem } from "../schemas/project";
import { readAdminProjectList } from "./service";

export type ProjectsOverviewDeps = {
  /** Every project with its draft state (default: the uncached admin list read; the Overview is a dynamic page). */
  readAdminList?: () => Promise<AdminProjectList>;
  /** The request time for relative dates. */
  now?: () => Date;
};

/** The completeness rule "3 projects published" (PRJ-081, as EXP-080). */
const PROJECTS_FOR_CHECK = 3;
/** Activity rows this slice contributes (the card shows a short recent list). */
const ACTIVITY_LIMIT = 5;

const titleOf = (item: AdminProjectListItem) => item.editing.name.trim() || "Untitled project";

/** A never-published project, or a live project with a saved draft (PRJ-081). */
const isDraft = (item: AdminProjectListItem) => item.status === "draft" || item.hasDraft;

/**
 * Projects' Overview contribution (PRJ-081, as EXP-080): published projects and drafts for the stat cards, one
 * attention row per draft (Continue to its editor), publish and draft-save activity from the project timestamps, and
 * the "3 projects published" completeness rule. One list read per Overview request.
 */
export function projectsOverviewSource(deps: ProjectsOverviewDeps = {}): OverviewSource {
  const readAdminList = deps.readAdminList ?? (() => readAdminProjectList());
  const now = deps.now ?? (() => new Date());
  // One read per Overview request through React's per-request cache (outside a request each call reads).
  const readOnce = cache(readAdminList);
  const items = async () => (await readOnce()).items;

  return {
    id: "projects",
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
        id: `projects-draft-${item.id}`,
        title:
          item.status === "published"
            ? `${titleOf(item)} has unpublished changes`
            : `${titleOf(item)} is a draft`,
        detail: `Saved ${relativeTime(item.draftUpdatedAt ?? item.updatedAt, clock)}. ${
          item.status === "published"
            ? "Publish to update the live project."
            : "Not on the site until you publish it."
        }`,
        actionLabel: "Continue",
        href: `/admin/projects/${item.id}`,
        icon: "code-folder",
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
          id: `projects-${verb === "published" ? "published" : "draft"}-${item.id}`,
          actor: "You",
          verb,
          subject: titleOf(item),
          relativeTime: relativeTime(at, clock),
          icon: verb === "published" ? "checkmark-circle-02" : "note-edit",
        }));
    },
    checklist: async () => [
      {
        id: "projects-three-published",
        label: `${PROJECTS_FOR_CHECK} projects published`,
        done:
          (await items()).filter((item) => item.status === "published").length >=
          PROJECTS_FOR_CHECK,
        href: "/admin/projects",
      },
    ],
  };
}

/** Registers the Projects Overview source (PRJ-081); called by `registerProjectHooks`. */
export function registerProjectsOverview(deps: ProjectsOverviewDeps = {}): void {
  registerOverviewSource(projectsOverviewSource(deps));
}
