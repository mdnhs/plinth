import { registerAdminNavCount, type AdminNavCount } from "@/features/admin-shell";
import { registerSectionSummary, type SectionSummary } from "@/features/sections";
import { countLabel, missingLogos } from "../lib/format";
import { visibleTechStack } from "../lib/visibility";
import type { AdminGroup, AdminTechStack } from "../schemas/tech-stack";
import { registerTechStackOverview, type TechStackOverviewDeps } from "./overview";
import { readAdminTechStack } from "./service";

export type TechStackHookDeps = {
  /** Every group and technology (default: the uncached admin read; the counts need each logo key). */
  readAdmin?: () => Promise<AdminTechStack>;
  /** The admin Overview source's reads (TEC-077). */
  overview?: TechStackOverviewDeps;
};

/** Visible technologies and the visible ones without a logo, both through the one visibility rule (TEC-008). */
function counts(groups: readonly AdminGroup[]): { tools: number; missing: number } {
  const tools = visibleTechStack(groups).reduce((sum, group) => sum + group.technologies.length, 0);
  return { tools, missing: missingLogos(groups).length };
}

/**
 * The Sections row line (TEC-076, `91:1469`, OD-181): "N tools", or "N tools · M missing logos" in the error tone
 * while M visible technologies have no logo.
 */
export function techStackSummary(groups: readonly AdminGroup[]): SectionSummary {
  const { tools, missing } = counts(groups);
  if (missing === 0) return { text: countLabel(tools, "tool") };
  return {
    text: `${countLabel(tools, "tool")} · ${missing} missing logo${missing === 1 ? "" : "s"}`,
    tone: "error",
  };
}

/**
 * The sidebar count and the mobile Content row (TEC-076, `108:4961`, OD-181): the visible count, with the line
 * "M logos missing" (error) or "N tools". Left out with no visible technology.
 */
export function techStackNavCount(groups: readonly AdminGroup[]): AdminNavCount | null {
  const { tools, missing } = counts(groups);
  if (tools === 0) return null;
  if (missing === 0) return { count: tools, summary: countLabel(tools, "tool") };
  return {
    count: tools,
    summary: `${missing} logo${missing === 1 ? "" : "s"} missing`,
    tone: "error",
  };
}

/**
 * Plugs the tech stack into the other slices (TEC-076, TEC-077): the Sections summary, the admin nav count (sidebar
 * and mobile Content row) and the admin Overview. Every count goes through `visibleTechStack` (TEC-008). No sitemap
 * source and no SEO rule (OD-184). The upload key reference source is registered by `index.ts`.
 */
export function registerTechStackHooks(deps: TechStackHookDeps = {}): void {
  const readAdmin = deps.readAdmin ?? (() => readAdminTechStack());

  registerSectionSummary("stack", async () => techStackSummary((await readAdmin()).groups));
  registerAdminNavCount("/admin/stack", async () => techStackNavCount((await readAdmin()).groups));
  // Published items, drafts, the missing-logo attention row and activity on /admin (TEC-077).
  registerTechStackOverview(deps.overview);
}
