import { unstable_rethrow } from "next/navigation";
import { registerAdminNavCount } from "@/features/admin-shell";
import {
  registerCurrentRoleProvider,
  registerHeroProofStat,
  type HeroProofStat,
} from "@/features/profile";
import { registerSectionPresence, registerSectionSummary } from "@/features/sections";
import { registerSeoRule, registerSitemapSource, type SitemapEntry } from "@/features/seo";
import { inclusiveMonths } from "../lib/period";
import type { PublicExperience } from "../schemas/experience";
import { registerExperienceOverview, type ExperienceOverviewDeps } from "./overview";
import { experienceGalleryAltRule, EXPERIENCE_GALLERY_ALT_RULE_ID } from "./seo-rules";
import { getPublishedExperience } from "./service";

export type ExperienceHookDeps = {
  /** Published roles in public order (default: the cached, `experience`-tagged read). */
  readPublished?: () => Promise<PublicExperience[]>;
  /** The admin Overview source's reads (EXP-080). */
  overview?: ExperienceOverviewDeps;
  /** The clock of the "years building" stat (EXP-092). */
  now?: () => Date;
};

/** Hero proof stat order (the Figma row: years, companies, GitHub contributions, case studies): Projects is 4. */
export const EXPERIENCE_YEARS_STAT_ORDER = 1;
export const EXPERIENCE_COMPANIES_STAT_ORDER = 2;

/** Roles the hero may count: published and shown on the homepage, like the "Currently at" role (EXP-089). */
function shownRoles(roles: readonly PublicExperience[]): PublicExperience[] {
  return roles.filter((role) => role.showOnHomepage);
}

/**
 * The hero stat "building for the web" (EXP-092): whole years from the earliest shown role's start month to the month
 * of `now`, written "4 yrs" as drawn ("1 yr" at one); null (the stat is hidden) when there is no role or under a year.
 */
export function yearsBuildingStat(
  roles: readonly PublicExperience[],
  now: Date,
): HeroProofStat | null {
  const starts = shownRoles(roles)
    .map((role) => role.startMonth)
    .filter((month): month is string => Boolean(month))
    .sort();
  const first = starts[0];
  if (!first) return null;
  const month = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const years = Math.floor(inclusiveMonths(first, month) / 12);
  return years > 0
    ? { value: `${years} ${years === 1 ? "yr" : "yrs"}`, label: "building for the web" }
    : null;
}

/**
 * The hero stat "product companies" (EXP-092): the number of distinct companies over the shown published roles (case
 * and surrounding spaces ignored); null (the stat is hidden) at 0.
 */
export function productCompaniesStat(roles: readonly PublicExperience[]): HeroProofStat | null {
  const companies = new Set(
    shownRoles(roles)
      .map((role) => role.company.trim().toLowerCase())
      .filter(Boolean),
  );
  return companies.size > 0
    ? {
        value: String(companies.size),
        label: companies.size === 1 ? "product company" : "product companies",
      }
    : null;
}

/** "N roles · M current" (EXP-078) over the published roles. */
export function experienceSummaryText(roles: readonly PublicExperience[]): string {
  const current = roles.filter((role) => role.isCurrent).length;
  return `${roles.length} ${roles.length === 1 ? "role" : "roles"} · ${current} current`;
}

/**
 * `/experience` while a published role is shown on the homepage (otherwise that page is a 404, EXP-069), plus each
 * role whose detail page is on, dated by its publish time (EXP-076).
 */
export function experienceSitemapEntries(roles: readonly PublicExperience[]): SitemapEntry[] {
  return [
    ...(roles.some((role) => role.showOnHomepage) ? [{ path: "/experience" }] : []),
    ...roles
      .filter((role) => role.showDetailsLink)
      .map((role) => ({
        path: `/experience/${role.slug}`,
        lastModified: new Date(role.publishedAt),
      })),
  ];
}

/**
 * The hero's "Currently at" role (EXP-079, EXP-089): the first published current role that is shown on the
 * homepage, so a role the owner hid never names its employer in the hero.
 */
export function currentRoleOf(roles: readonly PublicExperience[]): { company: string } | null {
  const current = roles.find((role) => role.isCurrent && role.showOnHomepage);
  return current ? { company: current.company } : null;
}

/**
 * The home Experience section renders (PGS-063): a published role is shown on the homepage, the same rule the
 * timeline uses (`toTimelineRoles`).
 */
export function experienceSectionPresent(roles: readonly PublicExperience[]): boolean {
  return roles.some((role) => role.showOnHomepage);
}

/**
 * Plugs Experience into the other slices (EXP-076..EXP-080): sitemap, SEO audit rule, Sections summary and presence, admin
 * nav count, the hero's current role and the admin Overview. Every public read goes through the cached `getPublishedExperience`, so a
 * cached consumer (the sitemap, the published profile's current company) picks up its `experience` tag and is
 * refreshed when a role is published or removed.
 */
export function registerExperienceHooks(deps: ExperienceHookDeps = {}): void {
  const readPublished = deps.readPublished ?? getPublishedExperience;

  registerSitemapSource(async () => experienceSitemapEntries(await readPublished()));
  registerSeoRule(EXPERIENCE_GALLERY_ALT_RULE_ID, async () => {
    try {
      return experienceGalleryAltRule(await readPublished());
    } catch (error) {
      // A Next prerender abort (ADM-016) is not a read failure: it propagates for React to handle.
      unstable_rethrow(error);
      // One slice's read failure must not break the whole audit; the rule is reported as passing.
      console.error("experience gallery alt rule could not read roles:", error);
      return experienceGalleryAltRule([]);
    }
  });
  registerSectionSummary("experience", async () => ({
    text: experienceSummaryText(await readPublished()),
  }));
  // The home navbar, the footer menu and About list the section only while it renders (PGS-063).
  registerSectionPresence("experience", async () =>
    experienceSectionPresent(await readPublished()),
  );
  registerAdminNavCount("/admin/experience", async () => {
    // Published roles only, like the summary line (OD-117: drafts are not counted by default).
    const roles = await readPublished();
    return roles.length > 0 ? { count: roles.length, summary: experienceSummaryText(roles) } : null;
  });
  registerCurrentRoleProvider(async () => currentRoleOf(await readPublished()));
  const now = deps.now ?? (() => new Date());
  registerHeroProofStat("experience-years", EXPERIENCE_YEARS_STAT_ORDER, async () =>
    yearsBuildingStat(await readPublished(), now()),
  );
  registerHeroProofStat("experience-companies", EXPERIENCE_COMPANIES_STAT_ORDER, async () =>
    productCompaniesStat(await readPublished()),
  );
  // Published items, drafts, attention, activity and the "3 experience roles" rule on /admin (EXP-080).
  registerExperienceOverview(deps.overview);
}
