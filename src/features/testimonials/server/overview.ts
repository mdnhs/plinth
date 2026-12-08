import { cache } from "react";
import {
  registerOverviewSource,
  type OverviewActivityItem,
  type OverviewSource,
} from "@/features/admin-shell";
import { relativeTime } from "@/shared/lib/relative-time";
import { visibleTestimonials } from "../lib/visibility";
import type { AdminTestimonials } from "../schemas/testimonials";
import { readAdminTestimonials } from "./service";

export type TestimonialOverviewDeps = {
  /** Every testimonial, shown or hidden (default: the uncached admin read; the Overview is a dynamic page). */
  readAdmin?: () => Promise<AdminTestimonials>;
  /** The request time for relative dates. */
  now?: () => Date;
};

/** Activity rows this slice contributes (the card shows a short recent list). */
const ACTIVITY_LIMIT = 5;

/** The completeness check (`90:1326`, OD-235): done at this many visible testimonials. */
const VISIBLE_FOR_CHECK = 2;

/**
 * Testimonials' Overview contribution (TST-077, OD-235): visible testimonials are published items and hidden ones
 * drafts; one completeness check "2+ testimonials", done at two visible (both through the one visibility rule,
 * TST-008); "You saved <Name>'s testimonial" activity from `updatedAt` (which only a save moves, TST-007), newest
 * first, hidden ones included (owner history, admin only). No attention rows. One read per Overview request.
 */
export function testimonialsOverviewSource(deps: TestimonialOverviewDeps = {}): OverviewSource {
  const readAdmin = deps.readAdmin ?? (() => readAdminTestimonials());
  const now = deps.now ?? (() => new Date());
  // stats, checklist and activity run for one Overview request: React's per-request cache gives them one read.
  const readOnce = cache(readAdmin);
  const items = async () => (await readOnce()).items;

  return {
    id: "testimonials",
    stats: async () => {
      const all = await items();
      const published = visibleTestimonials(all).length;
      return { publishedItems: published, drafts: all.length - published };
    },
    checklist: async () => [
      {
        id: "testimonials-two-visible",
        label: `${VISIBLE_FOR_CHECK}+ testimonials`,
        done: visibleTestimonials(await items()).length >= VISIBLE_FOR_CHECK,
        href: "/admin/testimonials",
      },
    ],
    activity: async () => {
      const clock = now();
      return [...(await items())]
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .slice(0, ACTIVITY_LIMIT)
        .map((item): OverviewActivityItem => ({
          id: `testimonials-saved-${item.id}`,
          actor: "You",
          verb: "saved",
          subject: `${item.authorName}'s testimonial`,
          relativeTime: relativeTime(new Date(item.updatedAt), clock),
          icon: "note-edit",
        }));
    },
  };
}

/** Registers the Testimonials Overview source (TST-077); called by `registerTestimonialHooks`. */
export function registerTestimonialOverview(deps: TestimonialOverviewDeps = {}): void {
  registerOverviewSource(testimonialsOverviewSource(deps));
}
