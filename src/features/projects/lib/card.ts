import type { PublicProject } from "../schemas/project";
import { categorySlug, projectMeta, safeHttpUrl } from "./format";
import { hasCaseStudy } from "./visibility";

/** What one public project card shows (PRJ-062), plain data so it can cross into the grid's client island. */
export type ProjectCardData = {
  slug: string;
  name: string;
  /** `ROLE · YEAR`, uppercase. */
  meta: string;
  summary: string;
  impact: string;
  stack: string[];
  /** The `-w960` cover variant (or the cover itself when it has no variants); null shows the dashed panel. */
  cover: { url: string; width: number; height: number } | null;
  /** Hover background pattern slug (from `/design-system/project-patterns/<slug>.svg`); null uses the default wave. */
  coverPattern: string | null;
  /** `/projects/<slug>` with the case study on, else the live site, else null (no link, no arrow; OD-141). */
  href: string | null;
  external: boolean;
  /** The `?category=` slug of the project's category ("" when it has none, OD-139). */
  category: string;
};

const COVER_WIDTH = 960;

/** The card of one published project (PRJ-062, OD-141). */
export function toProjectCardData(project: PublicProject): ProjectCardData {
  const variant =
    project.cover?.variants.find((v) => v.width === COVER_WIDTH) ?? project.cover?.variants.at(-1);
  const cover = project.cover
    ? variant
      ? { url: variant.url, width: variant.width, height: variant.height }
      : { url: project.cover.url, width: 1600, height: 1067 }
    : null;
  const caseStudy = hasCaseStudy(project);
  const liveUrl = safeHttpUrl(project.liveUrl);
  return {
    slug: project.slug,
    name: project.name,
    meta: projectMeta(project).toUpperCase(),
    summary: project.summary,
    impact: project.impact,
    stack: project.stack,
    cover,
    coverPattern: project.coverPattern ?? null,
    href: caseStudy ? `/projects/${project.slug}` : liveUrl,
    external: !caseStudy && Boolean(liveUrl),
    category: categorySlug(project.category),
  };
}
