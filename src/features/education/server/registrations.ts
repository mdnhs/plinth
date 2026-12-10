import { registerAdminNavCount } from "@/features/admin-shell";
import { registerSectionPresence, registerSectionSummary } from "@/features/sections";
import type { PublicEducation } from "../schemas/education";
import { registerEducationOverview, type EducationOverviewDeps } from "./overview";
import { getVisibleEducation } from "./service";

export type EducationHookDeps = {
  /** Visible entries in public order (default: the cached, `education`-tagged read through `visibleEducation`). */
  readVisible?: () => Promise<PublicEducation[]>;
  /** The admin Overview source's reads (EDU-077). */
  overview?: EducationOverviewDeps;
};

/** "1 entry" / "N entries" (EDU-076) over the visible entries. */
export function educationSummaryText(entries: readonly PublicEducation[]): string {
  return `${entries.length} ${entries.length === 1 ? "entry" : "entries"}`;
}

/**
 * Plugs Education into the other slices (EDU-076, EDU-077, PGS-063): the Sections summary and presence, the admin nav count (sidebar and
 * mobile Content row, OD-169) and the admin Overview. Both counts read the cached `getVisibleEducation`, which keeps
 * hidden entries out through the one visibility rule (EDU-008) and is refreshed by every write that changes it. No
 * sitemap source and no SEO rule (OD-166, OD-168). The upload key reference source is registered by `index.ts`.
 */
export function registerEducationHooks(deps: EducationHookDeps = {}): void {
  const readVisible = deps.readVisible ?? getVisibleEducation;

  registerSectionSummary("education", async () => ({
    text: educationSummaryText(await readVisible()),
  }));
  // The home navbar, the footer menu and About list the section only while it renders (PGS-063, EDU-008).
  registerSectionPresence("education", async () => (await readVisible()).length > 0);
  registerAdminNavCount("/admin/education", async () => {
    // Visible entries only, like the summary line (hidden entries are drafts, OD-158).
    const entries = await readVisible();
    return entries.length > 0
      ? { count: entries.length, summary: educationSummaryText(entries) }
      : null;
  });
  // Published items, drafts and activity on /admin (EDU-077).
  registerEducationOverview(deps.overview);
}
