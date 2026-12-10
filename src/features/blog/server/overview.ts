import { cache } from "react";
import {
  registerOverviewSource,
  type OverviewActivityItem,
  type OverviewAttentionItem,
  type OverviewSource,
} from "@/features/admin-shell";
import { relativeTime } from "@/shared/lib/relative-time";
import { effectiveStatus, isPublic } from "../lib/visibility";
import type { AdminPostListItem } from "../schemas/post";
import { readBlogItems } from "./service";

export type BlogOverviewDeps = {
  /** Every post with its draft state (default: the uncached list read; the Overview is a dynamic page). */
  readItems?: () => Promise<AdminPostListItem[]>;
  /** The request time (visibility and relative dates). */
  now?: () => Date;
};

/** Activity rows this slice contributes (the card shows a short recent list). */
const ACTIVITY_LIMIT = 5;
/** Drafts edited longer ago than this get no attention row (OD-205). */
const ATTENTION_DAYS = 30;
const DAY_MS = 24 * 60 * 60 * 1000;

const titleOf = (item: AdminPostListItem) => item.title.trim() || "Untitled post";
const editedAt = (item: AdminPostListItem) => item.draftUpdatedAt ?? item.updatedAt;

/** A draft for the Overview (OD-205): a post off the site, or a public or scheduled post with unpublished changes. */
const isDraft = (item: AdminPostListItem, now: Date) =>
  effectiveStatus(item, now) === "draft" || item.hasDraft;

/** When a public post went public: the later of its last public write and its date (a due schedule's time). */
function publishedAt(item: AdminPostListItem): Date {
  const date = item.scheduledAt ?? item.publishedAt;
  return date && date.getTime() > item.updatedAt.getTime() ? date : item.updatedAt;
}

type Event = { item: AdminPostListItem; verb: string; kind: string; at: Date };

/**
 * The blog's Overview contribution (BLG-080, OD-205): public posts are published items; drafts are posts off the
 * site plus posts with unpublished changes; one attention row per draft edited in the last 30 days; "You published",
 * "You scheduled", "You saved a draft of" activity, newest first; the "First blog post pinned" completeness rule.
 * Everything is classified through the visibility module (BLG-008). One read per Overview request.
 */
export function blogOverviewSource(deps: BlogOverviewDeps = {}): OverviewSource {
  const readItems = deps.readItems ?? (() => readBlogItems());
  const now = deps.now ?? (() => new Date());
  // stats, attention, activity and the checklist run for one Overview request: one read through React's cache.
  const readOnce = cache(readItems);

  return {
    id: "blog",
    stats: async () => {
      const items = await readOnce();
      const clock = now();
      return {
        publishedItems: items.filter((item) => isPublic(item, clock)).length,
        drafts: items.filter((item) => isDraft(item, clock)).length,
      };
    },
    attention: async () => {
      const clock = now();
      const since = clock.getTime() - ATTENTION_DAYS * DAY_MS;
      return (await readOnce())
        .filter((item) => isDraft(item, clock) && editedAt(item).getTime() >= since)
        .sort((a, b) => editedAt(b).getTime() - editedAt(a).getTime())
        .map((item): OverviewAttentionItem => ({
          id: `blog-draft-${item.id}`,
          title: `Finish “${titleOf(item)}”`,
          detail: `Draft · edited ${relativeTime(editedAt(item), clock)}`,
          actionLabel: "Continue",
          href: `/admin/blog/${item.id}`,
          icon: "note-edit",
        }));
    },
    activity: async () => {
      const clock = now();
      const events = (await readOnce()).flatMap((item): Event[] => {
        const state = effectiveStatus(item, clock);
        const list: Event[] = [];
        if (state === "published") {
          list.push({ item, verb: "published", kind: "published", at: publishedAt(item) });
        }
        if (state === "scheduled") {
          list.push({ item, verb: "scheduled", kind: "scheduled", at: item.updatedAt });
        }
        if (item.hasDraft && item.draftUpdatedAt) {
          list.push({ item, verb: "saved a draft of", kind: "draft", at: item.draftUpdatedAt });
        }
        return list;
      });
      return events
        .sort((a, b) => b.at.getTime() - a.at.getTime())
        .slice(0, ACTIVITY_LIMIT)
        .map(({ item, verb, kind, at }): OverviewActivityItem => ({
          id: `blog-${kind}-${item.id}`,
          actor: "You",
          verb,
          subject: titleOf(item),
          relativeTime: relativeTime(at, clock),
          icon: kind === "published" ? "checkmark-circle-02" : "note-edit",
        }));
    },
    checklist: async () => {
      const clock = now();
      return [
        {
          id: "blog-first-post-pinned",
          label: "First blog post pinned",
          done: (await readOnce()).some((item) => item.pinned && isPublic(item, clock)),
          href: "/admin/blog",
        },
      ];
    },
  };
}

/** Registers the blog Overview source (BLG-080); called by `registerBlogHooks`. */
export function registerBlogOverview(deps: BlogOverviewDeps = {}): void {
  registerOverviewSource(blogOverviewSource(deps));
}
