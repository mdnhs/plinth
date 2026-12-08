import { unstable_rethrow } from "next/navigation";
import { registerAdminNavCount } from "@/features/admin-shell";
import { registerHeroProofStat, type HeroProofStat } from "@/features/profile";
import { registerSectionPresence, registerSectionSummary } from "@/features/sections";
import { registerSeoRule, registerSitemapSource, type SitemapEntry } from "@/features/seo";
import { hasCaseStudy, listedProjects } from "../lib/visibility";
import type { PublicProject } from "../schemas/project";
import { registerProjectsOverview, type ProjectsOverviewDeps } from "./overview";
import { PROJECTS_META_DESCRIPTION_RULE_ID, projectsMetaDescriptionRule } from "./seo-rules";
import { getPublishedProjects } from "./service";

export type ProjectHookDeps = {
  /** Published projects in public order (default: the cached, `projects`-tagged read). */
  readPublished?: () => Promise<PublicProject[]>;
  /** The admin Overview source's reads (PRJ-081). */
  overview?: ProjectsOverviewDeps;
};

/** The Figma order of the hero proof stats: years building, companies, contributions, case studies (OD-84). */
export const PROJECTS_HERO_STAT_ORDER = 4;

/** "N projects · M featured" (PRJ-079) over the published projects. */
export function projectsSummaryText(projects: readonly PublicProject[]): string {
  const featured = projects.filter((project) => project.featured).length;
  return `${projects.length} ${projects.length === 1 ? "project" : "projects"} · ${featured} featured`;
}

/**
 * `/projects` while a published project is shown (otherwise that page is a 404, PRJ-069), plus each public detail
 * URL (case study on), dated by its publish time (PRJ-077).
 */
export function projectsSitemapEntries(projects: readonly PublicProject[]): SitemapEntry[] {
  return [
    ...(listedProjects(projects).length > 0 ? [{ path: "/projects" }] : []),
    ...projects.filter(hasCaseStudy).map((project) => ({
      path: `/projects/${project.slug}`,
      lastModified: new Date(project.publishedAt),
    })),
  ];
}

/**
 * The hero stat "featured case studies" (PRJ-080, OD-149): published projects that are shown, featured and have their
 * case study on; null (the stat is hidden) at 0.
 */
export function featuredCaseStudiesStat(projects: readonly PublicProject[]): HeroProofStat | null {
  const count = listedProjects(projects).filter(
    (project) => project.featured && hasCaseStudy(project),
  ).length;
  return count > 0 ? { value: String(count), label: "featured case studies" } : null;
}

/** The home Projects section renders (PGS-063): a published project is shown, as `homeProjects` (PRJ-014). */
export function projectsSectionPresent(projects: readonly PublicProject[]): boolean {
  return listedProjects(projects).length > 0;
}

/**
 * Plugs Projects into the other slices (PRJ-077..PRJ-081): sitemap, SEO audit rule, Sections summary, admin nav count,
 * the hero proof stat and the admin Overview. Every public read goes through the cached `getPublishedProjects`, so a
 * cached consumer (the sitemap, the published profile's hero stats) picks up its `projects` tag and is refreshed when
 * a project is published or removed.
 */
export function registerProjectHooks(deps: ProjectHookDeps = {}): void {
  const readPublished = deps.readPublished ?? getPublishedProjects;

  registerSitemapSource(async () => projectsSitemapEntries(await readPublished()));
  registerSeoRule(PROJECTS_META_DESCRIPTION_RULE_ID, async () => {
    try {
      return projectsMetaDescriptionRule(await readPublished());
    } catch (error) {
      // A Next prerender abort (ADM-016) is not a read failure: it propagates for React to handle.
      unstable_rethrow(error);
      // One slice's read failure must not break the whole audit; the rule is reported as passing.
      console.error("projects meta description rule could not read projects:", error);
      return projectsMetaDescriptionRule([]);
    }
  });
  registerSectionSummary("projects", async () => ({
    text: projectsSummaryText(await readPublished()),
  }));
  // The home navbar, the footer menu and About list the section only while it renders (PGS-063).
  registerSectionPresence("projects", async () => projectsSectionPresent(await readPublished()));
  registerAdminNavCount("/admin/projects", async () => {
    // Published projects only, like the summary line (OD-117: drafts are not counted by default).
    const projects = await readPublished();
    return projects.length > 0
      ? { count: projects.length, summary: projectsSummaryText(projects) }
      : null;
  });
  registerHeroProofStat("projects", PROJECTS_HERO_STAT_ORDER, async () =>
    featuredCaseStudiesStat(await readPublished()),
  );
  // Published items, drafts, attention, activity and the "3 projects published" rule on /admin (PRJ-081).
  registerProjectsOverview(deps.overview);
}
