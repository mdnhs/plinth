import { cache } from "react";
import {
  registerOverviewSource,
  type OverviewActivityItem,
  type OverviewAttentionItem,
  type OverviewSource,
} from "@/features/admin-shell";
import { relativeTime } from "@/shared/lib/relative-time";
import { missingLogos, missingLogosLine } from "../lib/format";
import { visibleTechStack } from "../lib/visibility";
import type { AdminTechStack } from "../schemas/tech-stack";
import { readAdminTechStack } from "./service";

export type TechStackOverviewDeps = {
  /** Every group and technology, shown or hidden (default: the uncached admin read; the Overview is dynamic). */
  readAdmin?: () => Promise<AdminTechStack>;
  /** The request time for relative dates. */
  now?: () => Date;
};

/** Activity rows this slice contributes (the card shows a short recent list). */
const ACTIVITY_LIMIT = 5;

/**
 * The tech stack's Overview contribution (TEC-077, OD-185): visible technologies are published items and hidden ones
 * drafts (through the one visibility rule, TEC-008); one danger attention row while a visible technology has no logo;
 * "You saved <Name>" activity from `updatedAt` (which only a save moves, TEC-009), newest first. No completeness
 * rule. One read per Overview request.
 */
export function techStackOverviewSource(deps: TechStackOverviewDeps = {}): OverviewSource {
  const readAdmin = deps.readAdmin ?? (() => readAdminTechStack());
  const now = deps.now ?? (() => new Date());
  // stats, attention and activity run for one Overview request: React's per-request cache gives them one read.
  const readOnce = cache(readAdmin);
  const groups = async () => (await readOnce()).groups;

  return {
    id: "tech-stack",
    stats: async () => {
      const all = await groups();
      const total = all.reduce((sum, group) => sum + group.technologies.length, 0);
      const published = visibleTechStack(all).reduce(
        (sum, group) => sum + group.technologies.length,
        0,
      );
      return { publishedItems: published, drafts: total - published };
    },
    attention: async () => {
      const missing = missingLogos(await groups());
      if (missing.length === 0) return [];
      const names = missing.map((tech) => tech.name);
      const item: OverviewAttentionItem = {
        id: "tech-stack-missing-logos",
        title:
          missing.length === 1
            ? "1 technology is missing a logo"
            : `${missing.length} technologies are missing a logo`,
        detail: `${missingLogosLine(names)} ${missing.length === 1 ? "shows" : "show"} initials on the site until you upload an SVG.`,
        actionLabel: "Upload logos",
        href: "/admin/stack",
        icon: "alert-circle",
        tone: "danger",
      };
      return [item];
    },
    activity: async () => {
      const clock = now();
      return (await groups())
        .flatMap((group) => group.technologies)
        .sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
        .slice(0, ACTIVITY_LIMIT)
        .map((tech): OverviewActivityItem => ({
          id: `tech-stack-saved-${tech.id}`,
          actor: "You",
          verb: "saved",
          subject: tech.name,
          relativeTime: relativeTime(new Date(tech.updatedAt), clock),
          icon: "note-edit",
        }));
    },
  };
}

/** Registers the tech stack Overview source (TEC-077); called by `registerTechStackHooks`. */
export function registerTechStackOverview(deps: TechStackOverviewDeps = {}): void {
  registerOverviewSource(techStackOverviewSource(deps));
}
