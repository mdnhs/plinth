import type { SeoRuleOutcome } from "@/features/seo";
import { hasCaseStudy } from "../lib/visibility";
import type { PublicProject } from "../schemas/project";

export const PROJECTS_META_DESCRIPTION_RULE_ID = "projects-meta-description";

/**
 * PRJ-078 (Figma issue row `2088:16715`): public project detail pages (published, case study on) without a meta
 * description. Severity `error`: Figma draws this issue on the `destructive` icon tile (`2088:16716`), unlike the
 * gallery alt issue (`2088:16751`, `warning`). The detail names each project in public order.
 */
export function projectsMetaDescriptionRule(projects: readonly PublicProject[]): SeoRuleOutcome {
  const missing = projects
    .filter(hasCaseStudy)
    .filter((project) => project.metaDescription.trim() === "");
  const names = missing.map((project) => project.name).join(", ");
  return {
    id: PROJECTS_META_DESCRIPTION_RULE_ID,
    passed: missing.length === 0,
    severity: "error",
    title:
      missing.length === 1
        ? "1 project page has no meta description"
        : `${missing.length} project pages have no meta description`,
    detail: names
      ? `Search results show the summary instead. ${names}.`
      : "Search results show the summary instead.",
    fixHref: "/admin/projects",
    fixLabel: "Write descriptions",
  };
}
