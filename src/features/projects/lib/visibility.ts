import { categorySlug } from "./format";

/**
 * The one set of public visibility rules for projects (PRJ-014, PRJ-068, PRJ-069, OD-139, OD-140). Pages, the public
 * API, the sitemap, the proxy decision, the hero stat and the SEO rule all go through these functions. Every input
 * list is the published projects in `position` order (`getPublishedProjects()`); drafts never reach it.
 */
type Visible = { showOnHomepage: boolean };

/** At most this many projects in the home section (PRJ-014). */
export const HOME_PROJECTS_MAX = 4;

/** The projects `/projects` lists (PRJ-014, PRJ-069): every shown project, in `position` order. */
export function listedProjects<T extends Visible>(list: readonly T[]): T[] {
  return list.filter((p) => p.showOnHomepage);
}

/**
 * The home section's projects (PRJ-014, OD-140): the shown ones with `featured` first, then the rest, each group in
 * `position` order, at most four.
 */
export function homeProjects<T extends Visible & { featured: boolean }>(list: readonly T[]): T[] {
  const shown = listedProjects(list);
  return [...shown.filter((p) => p.featured), ...shown.filter((p) => !p.featured)].slice(
    0,
    HOME_PROJECTS_MAX,
  );
}

/** True when the project has a public detail page (PRJ-069): its case study is on. */
export function hasCaseStudy(project: { showCaseStudy: boolean }): boolean {
  return project.showCaseStudy;
}

/**
 * The Next project of a detail page (PRJ-068, OD-148): the next project after `slug` in `/projects` order whose case
 * study is on; null after the last one or when `slug` is not listed.
 */
export function nextProject<T extends Visible & { slug: string; showCaseStudy: boolean }>(
  list: readonly T[],
  slug: string,
): T | null {
  const listed = listedProjects(list);
  const index = listed.findIndex((p) => p.slug === slug);
  if (index === -1) return null;
  return listed.slice(index + 1).find(hasCaseStudy) ?? null;
}

export type ProjectCategory = { label: string; slug: string };

/**
 * The `/projects` filter chips besides "All" (OD-139): the categories of the listed projects in order of first
 * appearance, one per slug. Empty when fewer than two categories exist (the chips are hidden then).
 */
export function projectCategories<T extends Visible & { category: string }>(
  list: readonly T[],
): ProjectCategory[] {
  const seen = new Map<string, ProjectCategory>();
  for (const p of listedProjects(list)) {
    const label = p.category.trim();
    const slug = categorySlug(label);
    if (label && slug && !seen.has(slug)) seen.set(slug, { label, slug });
  }
  return seen.size >= 2 ? [...seen.values()] : [];
}
