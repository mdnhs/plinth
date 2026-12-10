import { cacheLife, cacheTag } from "next/cache";
import { cacheTags } from "@/server/cache";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import { mediaUrl } from "@/shared/lib/rich-text/media";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import {
  hasCaseStudy,
  homeProjects,
  listedProjects,
  nextProject,
  projectCategories,
  type ProjectCategory,
} from "../lib/visibility";
import type { PublicProject } from "../schemas/project";
import { getPublishedProjectBySlug, getPublishedProjects } from "./service";

/**
 * One project in the public API (PRJ-021, PRJ-022): published values with resolved media URLs only. No database id,
 * no `updatedAt` (it moves on every draft save), no upload key: rich text image sources are public URLs too.
 */
export type ProjectPayload = Omit<
  PublicProject,
  "id" | "updatedAt" | "mediaBaseUrl" | "showOnHomepage" | "showCaseStudy"
> & {
  /** `/projects/<slug>` when the case study is on, else null (PRJ-022: no detail URL). */
  detailUrl: string | null;
};

/** Rewrites each rich text image `src` (an upload key) to its public URL; an image without one is left out. */
function resolveDetailImages(doc: RichTextDoc, base: string | null): RichTextDoc {
  const walk = (node: unknown): unknown => {
    if (!node || typeof node !== "object") return node;
    const record = node as { type?: unknown; attrs?: Record<string, unknown>; content?: unknown };
    if (record.type === "image") {
      const src = typeof record.attrs?.src === "string" ? mediaUrl(base, record.attrs.src) : null;
      return src ? { ...record, attrs: { ...record.attrs, src } } : null;
    }
    if (!Array.isArray(record.content)) return record;
    return { ...record, content: record.content.map(walk).filter((child) => child !== null) };
  };
  const resolved = walk(doc) as RichTextDoc;
  return resolved.content.length > 0 ? resolved : structuredClone(EMPTY_RICH_TEXT);
}

/**
 * The public payload of one project (PRJ-021). A project whose case study is off has no details, no gallery, no
 * detail URL and no detail-page SEO fields (PRJ-022), so the API never shows what the pages hide.
 */
export function toProjectPayload(project: PublicProject): ProjectPayload {
  // An allow-list: a field added to `PublicProject` later never reaches the API by accident.
  const shared = {
    slug: project.slug,
    name: project.name,
    role: project.role,
    category: project.category,
    year: project.year,
    liveUrl: project.liveUrl,
    repoUrl: project.repoUrl,
    featured: project.featured,
    cover: project.cover,
    coverPattern: project.coverPattern,
    summary: project.summary,
    impact: project.impact,
    stack: project.stack,
    metaTitle: project.metaTitle,
    metaDescription: project.metaDescription,
    ogImageUrl: project.ogImageUrl,
    publishedAt: project.publishedAt,
  };
  if (!hasCaseStudy(project)) {
    return {
      ...shared,
      // No detail page, so no page meta and no share image URL that appears nowhere on the site.
      metaTitle: "",
      metaDescription: "",
      ogImageUrl: null,
      details: structuredClone(EMPTY_RICH_TEXT),
      detailsText: "",
      gallery: [],
      detailUrl: null,
    };
  }
  return {
    ...shared,
    details: resolveDetailImages(project.details, project.mediaBaseUrl),
    detailsText: project.detailsText,
    gallery: project.gallery,
    detailUrl: `/projects/${project.slug}`,
  };
}

export type ProjectsListView = {
  /** The projects `/projects` lists, in order (PRJ-014, PRJ-069). */
  projects: PublicProject[];
  /** The filter chips besides "All" (OD-139). */
  categories: ProjectCategory[];
};

/** What `/projects` renders for the published projects (PRJ-064): the listed projects and their categories. */
export function projectsListView(all: readonly PublicProject[]): ProjectsListView {
  return { projects: listedProjects(all), categories: projectCategories(all) };
}

/** `GET /api/projects` (PRJ-022): exactly the projects `/projects` lists, each as its public payload. */
export function projectListPayload(all: readonly PublicProject[]): ProjectPayload[] {
  return projectsListView(all).projects.map(toProjectPayload);
}

export type ProjectSlugView =
  | { kind: "project"; project: PublicProject }
  | { kind: "redirect"; to: string }
  | { kind: "missing" };

export type ProjectDetailView =
  | { kind: "project"; project: PublicProject; next: PublicProject | null }
  | { kind: "redirect"; to: string }
  | { kind: "missing" };

/**
 * What one detail URL is (PRJ-008, PRJ-069): the project when it is published with its case study on, a redirect for
 * an old slug whose project has its case study on, else missing (404). `readBySlug` is the cached public read; the
 * API and the page share this decision.
 */
export async function resolveProjectSlug(
  slug: string,
  readBySlug: (slug: string) => Promise<PublicProject | { redirectTo: string } | null>,
): Promise<ProjectSlugView> {
  const found = await readBySlug(slug);
  if (!found) return { kind: "missing" };
  if ("redirectTo" in found) {
    const target = await readBySlug(found.redirectTo);
    return target && !("redirectTo" in target) && hasCaseStudy(target)
      ? { kind: "redirect", to: target.slug }
      : { kind: "missing" };
  }
  return hasCaseStudy(found) ? { kind: "project", project: found } : { kind: "missing" };
}

/** A detail page (PRJ-066, PRJ-068): `resolveProjectSlug` plus the Next project. */
export async function resolveProjectDetail(
  slug: string,
  readBySlug: (slug: string) => Promise<PublicProject | { redirectTo: string } | null>,
  readAll: () => Promise<PublicProject[]>,
): Promise<ProjectDetailView> {
  const view = await resolveProjectSlug(slug, readBySlug);
  if (view.kind !== "project") return view;
  return { ...view, next: nextProject(await readAll(), view.project.slug) };
}

/** The `/projects` page data (PRJ-064): one cached read tagged `projects` (and `site-settings` for media URLs). */
export async function getProjectsListView(): Promise<ProjectsListView> {
  "use cache";
  cacheTag(cacheTags.projects, cacheTags.siteSettings);
  cacheLife("max");
  return projectsListView(await getPublishedProjects());
}

/** The home section's projects (PRJ-014, PRJ-060): one cached read tagged like the list. */
export async function getHomeProjects(): Promise<PublicProject[]> {
  "use cache";
  cacheTag(cacheTags.projects, cacheTags.siteSettings);
  cacheLife("max");
  return homeProjects(await getPublishedProjects());
}

/** One detail page's data (PRJ-066), cached and tagged like the list. */
export async function getProjectDetail(slug: string): Promise<ProjectDetailView> {
  "use cache";
  cacheTag(cacheTags.projects, cacheTags.siteSettings);
  cacheLife("days");
  return resolveProjectDetail(slug, getPublishedProjectBySlug, getPublishedProjects);
}

/** Slugs of the prerendered detail pages (PRJ-070): published projects with their case study on. */
export async function getProjectDetailSlugs(): Promise<string[]> {
  "use cache";
  cacheTag(cacheTags.projects);
  cacheLife("max");
  return (await getPublishedProjects()).filter(hasCaseStudy).map((p) => p.slug);
}
