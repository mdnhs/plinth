import { beforeAll, describe, expect, it, vi } from "vitest";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { ProjectSnapshotRow } from "@/server/db/schema";
import type { AdminProjectListItem, PublicProject } from "../schemas/project";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const adminShell = await import("@/features/admin-shell");
const { readAdminNavCounts } = adminShell;
const { resolveHeroProofStats } = await import("@/features/profile");
const { readSectionSummaries } = await import("@/features/sections");
const { buildSitemap, evaluateSeoRules } = await import("@/features/seo");
const { defaultSiteSettings } = await import("@/features/site-settings");
const {
  registerProjectHooks,
  projectsSummaryText,
  projectsSitemapEntries,
  featuredCaseStudiesStat,
  PROJECTS_HERO_STAT_ORDER,
} = await import("../server/registrations");
const { projectsOverviewSource } = await import("../server/overview");
const { projectsMetaDescriptionRule } = await import("../server/seo-rules");
const { emptyProjectEditable } = await import("../schemas/project");

let n = 0;
function published(overrides: Partial<PublicProject>): PublicProject {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    slug: `project-${n}`,
    name: `Project ${n}`,
    role: "Lead engineer",
    category: "Web apps",
    year: 2025,
    liveUrl: null,
    repoUrl: null,
    featured: false,
    cover: null,
    summary: "Summary.",
    impact: "",
    details: structuredClone(EMPTY_RICH_TEXT),
    detailsText: "",
    stack: [],
    gallery: [],
    metaTitle: "",
    metaDescription: "A description.",
    ogImageUrl: null,
    showOnHomepage: true,
    showCaseStudy: true,
    mediaBaseUrl: null,
    publishedAt: "2026-02-01T10:00:00.000Z",
    updatedAt: "2026-02-01T10:00:00.000Z",
    ...overrides,
  };
}

const PROJECTS: PublicProject[] = [
  published({
    slug: "skyvoya",
    name: "Skyvoya",
    featured: true,
    metaDescription: "",
    publishedAt: "2026-03-04T05:06:07.000Z",
  }),
  published({ slug: "tripwell", name: "Tripwell", featured: true }),
  published({ slug: "canvasly", name: "Canvasly", metaDescription: " " }),
  // Featured but hidden: not a hero case study, but its case study page is public.
  published({ slug: "hidden", name: "Hidden", featured: true, showOnHomepage: false }),
  // Featured, shown, case study off: no detail page, no sitemap URL, no SEO issue, no hero stat.
  published({
    slug: "card-only",
    name: "Card only",
    featured: true,
    showCaseStudy: false,
    metaDescription: "",
  }),
];

describe("projects slice hooks", () => {
  beforeAll(() => {
    registerProjectHooks({ readPublished: async () => PROJECTS });
  });

  it("[PRJ-077] the sitemap lists /projects and every public detail URL with lastModified = publishedAt", async () => {
    const entries = await buildSitemap("https://site.example");
    expect(entries).toContainEqual({ url: "https://site.example/projects" });
    expect(entries).toContainEqual({
      url: "https://site.example/projects/skyvoya",
      lastModified: new Date("2026-03-04T05:06:07.000Z"),
    });
    expect(entries).toContainEqual({
      url: "https://site.example/projects/hidden",
      lastModified: new Date("2026-02-01T10:00:00.000Z"),
    });
    expect(entries.map((e) => e.url)).not.toContain("https://site.example/projects/card-only");
  });

  it("[PRJ-077] the sitemap lists /projects only while a published project is shown", () => {
    const hidden = published({ slug: "only-hidden", showOnHomepage: false });
    expect(projectsSitemapEntries([hidden]).map((e) => e.path)).toEqual(["/projects/only-hidden"]);
    expect(projectsSitemapEntries([])).toEqual([]);
    const cardOnly = published({ slug: "card", showCaseStudy: false });
    expect(projectsSitemapEntries([cardOnly]).map((e) => e.path)).toEqual(["/projects"]);
  });

  it("[PRJ-078] the meta description rule counts public project pages without a meta description", async () => {
    const { issues } = await evaluateSeoRules(defaultSiteSettings());
    expect(issues).toContainEqual({
      id: "projects-meta-description",
      // Figma `2088:16715` draws this issue on the `destructive` tile (`2088:16716`), so it is an error.
      severity: "error",
      title: "2 project pages have no meta description",
      detail: "Search results show the summary instead. Skyvoya, Canvasly.",
      fixHref: "/admin/projects",
      fixLabel: "Write descriptions",
    });
  });

  it("[PRJ-078] the meta description rule passes when every public page has one and uses the singular for one", () => {
    expect(projectsMetaDescriptionRule([published({})]).passed).toBe(true);
    // A case-study-off project has no page, so it never counts.
    expect(
      projectsMetaDescriptionRule([published({ showCaseStudy: false, metaDescription: "" })])
        .passed,
    ).toBe(true);
    const one = projectsMetaDescriptionRule([published({ name: "Solo", metaDescription: "" })]);
    expect(one).toMatchObject({ passed: false, title: "1 project page has no meta description" });
  });

  it("[PRJ-079] the Projects section summary reads 'N projects · M featured'", async () => {
    expect((await readSectionSummaries()).projects).toEqual({ text: "5 projects · 4 featured" });
    expect(projectsSummaryText([PROJECTS[2]!])).toBe("1 project · 0 featured");
  });

  it("[PRJ-079] the admin sidebar and the mobile Content row get the published count and summary", async () => {
    expect((await readAdminNavCounts())["/admin/projects"]).toEqual({
      count: 5,
      summary: "5 projects · 4 featured",
    });
  });

  it("[PRJ-080] the hero stat counts published, shown, featured projects with a case study", async () => {
    expect(await resolveHeroProofStats()).toContainEqual({
      value: "2",
      label: "featured case studies",
    });
    expect(PROJECTS_HERO_STAT_ORDER).toBe(4);
  });

  it("[PRJ-080] the hero stat is hidden when no project qualifies", () => {
    expect(featuredCaseStudiesStat([])).toBeNull();
    expect(
      featuredCaseStudiesStat([
        published({ featured: false }),
        published({ featured: true, showCaseStudy: false }),
        published({ featured: true, showOnHomepage: false }),
      ]),
    ).toBeNull();
  });
});

describe("projects Overview source (PRJ-081)", () => {
  const { collectOverviewData, clearOverviewSources } = adminShell;
  const now = new Date("2026-12-05T12:00:00Z");
  const editing = (name: string): ProjectSnapshotRow => ({ ...emptyProjectEditable(), name });
  const item = (over: Partial<AdminProjectListItem>): AdminProjectListItem => ({
    id: "00000000-0000-4000-8000-000000000001",
    slug: "skyvoya",
    status: "published",
    position: 0,
    editing: editing("Skyvoya"),
    published: { slug: "skyvoya", featured: false, showOnHomepage: true, showCaseStudy: true },
    hasDraft: false,
    version: 1,
    publishedAt: new Date("2026-12-01T12:00:00Z"),
    draftUpdatedAt: null,
    updatedAt: new Date("2026-12-01T12:00:00Z"),
    ...over,
  });
  const items: AdminProjectListItem[] = [
    item({ id: "00000000-0000-4000-8000-0000000000a1", editing: editing("Skyvoya") }),
    item({
      id: "00000000-0000-4000-8000-0000000000a2",
      editing: editing("Tripwell"),
      hasDraft: true,
      draftUpdatedAt: new Date("2026-12-05T10:00:00Z"),
      publishedAt: new Date("2026-11-01T12:00:00Z"),
    }),
    item({
      id: "00000000-0000-4000-8000-0000000000a3",
      status: "draft",
      editing: editing(""),
      hasDraft: true,
      publishedAt: null,
      draftUpdatedAt: new Date("2026-12-04T12:00:00Z"),
    }),
  ];
  const readAdminList = async () => ({
    items,
    orderVersion: 1,
    storagePublicBaseUrl: null,
    storageConfigured: false,
  });
  const source = () => projectsOverviewSource({ readAdminList, now: () => now });

  it("[PRJ-081] counts published projects and drafts (never-published projects and saved drafts of live ones)", async () => {
    expect(await source().stats!()).toEqual({ publishedItems: 2, drafts: 2 });
  });

  it("[PRJ-081] each draft needs attention with Continue to its editor", async () => {
    expect(await source().attention!()).toEqual([
      {
        id: "projects-draft-00000000-0000-4000-8000-0000000000a2",
        title: "Tripwell has unpublished changes",
        detail: "Saved 2 hours ago. Publish to update the live project.",
        actionLabel: "Continue",
        href: "/admin/projects/00000000-0000-4000-8000-0000000000a2",
        icon: "code-folder",
      },
      {
        id: "projects-draft-00000000-0000-4000-8000-0000000000a3",
        title: "Untitled project is a draft",
        detail: "Saved 1 day ago. Not on the site until you publish it.",
        actionLabel: "Continue",
        href: "/admin/projects/00000000-0000-4000-8000-0000000000a3",
        icon: "code-folder",
      },
    ]);
  });

  it("[PRJ-081] activity lists 'You published' and 'You saved a draft of', newest first", async () => {
    const activity = await source().activity!();
    expect(activity.map((a) => `${a.actor} ${a.verb} ${a.subject} · ${a.relativeTime}`)).toEqual([
      "You saved a draft of Tripwell · 2 hours ago",
      "You saved a draft of Untitled project · 1 day ago",
      "You published Skyvoya · 4 days ago",
      "You published Tripwell · 1 month ago",
    ]);
    expect(new Set(activity.map((a) => a.id)).size).toBe(activity.length);
  });

  it("[PRJ-081] the completeness checklist has the '3 projects published' rule", async () => {
    expect(await source().checklist!()).toEqual([
      {
        id: "projects-three-published",
        label: "3 projects published",
        done: false,
        href: "/admin/projects",
      },
    ]);
  });

  it("[PRJ-081] the registered source feeds the Overview snapshot (stats, attention, activity)", async () => {
    clearOverviewSources();
    registerProjectHooks({
      readPublished: async () => PROJECTS,
      overview: { readAdminList, now: () => now },
    });
    const snapshot = await collectOverviewData();
    expect(snapshot.stats).toMatchObject({ publishedItems: 2, drafts: 2 });
    expect(snapshot.attention).toHaveLength(2);
    expect(snapshot.activity).toHaveLength(4);
    expect(snapshot.failedSources.stats).toEqual([]);
  });
});

describe("projects hooks and Next prerender aborts", () => {
  it("[PRJ-078] the meta description rule lets a prerender abort propagate instead of logging it as a read failure", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const abort = Object.assign(new Error('"use cache" called after prerender ended'), {
      digest: "HANGING_PROMISE_REJECTION",
    });
    registerProjectHooks({ readPublished: () => Promise.reject(abort) });
    await expect(evaluateSeoRules(defaultSiteSettings())).rejects.toMatchObject({
      digest: "HANGING_PROMISE_REJECTION",
    });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
