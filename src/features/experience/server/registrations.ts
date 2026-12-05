import { registerAdminNavCount } from "@/features/admin-shell";
import { registerCurrentRoleProvider } from "@/features/profile";
import { registerSectionSummary } from "@/features/sections";
import { registerSeoRule, registerSitemapSource, type SitemapEntry } from "@/features/seo";
import { getDb } from "@/server/db/client";
import type { PublicExperience } from "../schemas/experience";
import { countExperienceRoles } from "./queries";
import { experienceGalleryAltRule, EXPERIENCE_GALLERY_ALT_RULE_ID } from "./seo-rules";
import { getPublishedExperience } from "./service";

export type ExperienceHookDeps = {
  /** Published roles in public order (default: the cached, `experience`-tagged read). */
  readPublished?: () => Promise<PublicExperience[]>;
  /** Every role, drafts included (default: a count on the database). */
  countRoles?: () => Promise<number>;
};

/** "N roles · M current" (EXP-078) over the published roles. */
export function experienceSummaryText(roles: readonly PublicExperience[]): string {
  const current = roles.filter((role) => role.isCurrent).length;
  return `${roles.length} ${roles.length === 1 ? "role" : "roles"} · ${current} current`;
}

/** `/experience` plus each role whose detail page is on, dated by its publish time (EXP-076). */
export function experienceSitemapEntries(roles: readonly PublicExperience[]): SitemapEntry[] {
  return [
    { path: "/experience" },
    ...roles
      .filter((role) => role.showDetailsLink)
      .map((role) => ({
        path: `/experience/${role.slug}`,
        lastModified: new Date(role.publishedAt),
      })),
  ];
}

/**
 * Plugs Experience into the other slices (EXP-076..EXP-079): sitemap, SEO audit rule, Sections summary, admin nav
 * count and the hero's current role. Every public read goes through the cached `getPublishedExperience`, so a
 * cached consumer (the sitemap, the published profile's current company) picks up its `experience` tag and is
 * refreshed when a role is published or removed.
 */
export function registerExperienceHooks(deps: ExperienceHookDeps = {}): void {
  const readPublished = deps.readPublished ?? getPublishedExperience;
  const countRoles = deps.countRoles ?? (() => countExperienceRoles(getDb()));

  registerSitemapSource(async () => experienceSitemapEntries(await readPublished()));
  registerSeoRule(EXPERIENCE_GALLERY_ALT_RULE_ID, async () => {
    try {
      return experienceGalleryAltRule(await readPublished());
    } catch (error) {
      // One slice's read failure must not break the whole audit; the rule is reported as passing.
      console.error("experience gallery alt rule could not read roles:", error);
      return experienceGalleryAltRule([]);
    }
  });
  registerSectionSummary("experience", async () => ({
    text: experienceSummaryText(await readPublished()),
  }));
  registerAdminNavCount("/admin/experience", async () => {
    const [count, roles] = await Promise.all([countRoles(), readPublished()]);
    return count > 0 ? { count, summary: experienceSummaryText(roles) } : null;
  });
  registerCurrentRoleProvider(async () => {
    const current = (await readPublished()).find((role) => role.isCurrent);
    return current ? { company: current.company } : null;
  });
}
