import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminGroup, AdminTechStack, AdminTechnology } from "../schemas/tech-stack";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

// The real visibility module, watched: every consumer must count through it (TEC-008). `override`, when set,
// replaces the module's answer, so a test can prove that answer is what a consumer counts.
const visibility = vi.hoisted(() => ({
  calls: 0,
  override: null as null | ((groups: readonly unknown[]) => unknown[]),
}));
vi.mock("../lib/visibility", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/visibility")>();
  return {
    visibleTechStack: (groups: Parameters<typeof actual.visibleTechStack>[0]) => {
      visibility.calls += 1;
      return visibility.override ? visibility.override(groups) : actual.visibleTechStack(groups);
    },
  };
});

const { readAdminNavCounts, collectOverviewData, clearOverviewSources } =
  await import("@/features/admin-shell");
const { readSectionSummaries } = await import("@/features/sections");
const { buildSitemap, evaluateSeoRules } = await import("@/features/seo");
const { defaultSiteSettings } = await import("@/features/site-settings");
const { registerTechStackHooks, techStackSummary, techStackNavCount } =
  await import("../server/registrations");
const { techStackOverviewSource } = await import("../server/overview");

const LOGO = "uploads/2026/00000000-0000-4000-8000-0000000000e1-w256.webp";

let n = 0;
function tech(overrides: Partial<AdminTechnology> = {}): AdminTechnology {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    groupId: "00000000-0000-4000-8000-00000000a000",
    name: `Tool ${n}`,
    monogram: "",
    logoKey: LOGO,
    logo: null,
    visible: true,
    position: n,
    version: 1,
    updatedAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

function group(name: string, technologies: AdminTechnology[], position = 0): AdminGroup {
  return { id: `group-${name}`, name, position, version: 1, technologies };
}

function stack(groups: AdminGroup[]): AdminTechStack {
  return {
    groups,
    settings: {
      autoScroll: false,
      showNames: true,
      grayscaleUntilHover: false,
      scrollSpeed: "slow",
    },
    groupsVersion: 1,
    settingsVersion: 0,
    storageConfigured: false,
    storagePublicBaseUrl: null,
  };
}

/** 14 visible tools (3 without a logo), one hidden tool without a logo and one all-hidden group, as drawn. */
function drawn(): AdminGroup[] {
  return [
    group("Frontend", [
      tech({ name: "Next.js", logoKey: null }),
      ...Array.from({ length: 4 }, () => tech()),
    ]),
    group(
      "Backend & data",
      [
        tech({ name: "Node.js", logoKey: null }),
        tech({ name: "PostgreSQL", logoKey: null }),
        tech({ name: "Hidden tool", logoKey: null, visible: false }),
      ],
      1,
    ),
    group(
      "Tools",
      Array.from({ length: 3 }, () => tech()),
      2,
    ),
    group(
      "AI",
      Array.from({ length: 4 }, () => tech()),
      3,
    ),
    group("Secret", [tech({ name: "Secret", visible: false })], 4),
  ];
}

beforeEach(() => {
  visibility.calls = 0;
  visibility.override = null;
});

afterEach(() => {
  visibility.override = null;
});

describe("tech stack slice hooks", () => {
  it("[TEC-076] the summary reads 'N tools · M missing logos' in the error tone while visible logos are missing", () => {
    expect(techStackSummary(drawn())).toEqual({
      text: "14 tools · 3 missing logos",
      tone: "error",
    });
    expect(
      techStackSummary([group("Frontend", [tech(), tech({ name: "Next.js", logoKey: null })])]),
    ).toEqual({ text: "2 tools · 1 missing logo", tone: "error" });
  });

  it("[TEC-076] the summary reads '1 tool' / 'N tools' when nothing is missing", () => {
    expect(techStackSummary([group("Frontend", [tech()])])).toEqual({ text: "1 tool" });
    expect(techStackSummary([group("Frontend", [tech(), tech()])])).toEqual({ text: "2 tools" });
    expect(techStackSummary([])).toEqual({ text: "0 tools" });
  });

  it("[TEC-076] the nav count is the visible count with 'M logos missing' (error) or 'N tools', left out with none", () => {
    expect(techStackNavCount(drawn())).toEqual({
      count: 14,
      summary: "3 logos missing",
      tone: "error",
    });
    expect(techStackNavCount([group("Frontend", [tech(), tech({ logoKey: null })])])).toEqual({
      count: 2,
      summary: "1 logo missing",
      tone: "error",
    });
    expect(techStackNavCount([group("Frontend", [tech(), tech()])])).toEqual({
      count: 2,
      summary: "2 tools",
    });
    expect(techStackNavCount([group("Secret", [tech({ visible: false })])])).toBeNull();
  });

  it("[TEC-076] the registered hooks feed the Sections row and the admin nav count", async () => {
    registerTechStackHooks({ readAdmin: async () => stack(drawn()) });
    expect((await readSectionSummaries()).stack).toEqual({
      text: "14 tools · 3 missing logos",
      tone: "error",
    });
    expect((await readAdminNavCounts())["/admin/stack"]).toEqual({
      count: 14,
      summary: "3 logos missing",
      tone: "error",
    });
    registerTechStackHooks({ readAdmin: async () => stack([]) });
    expect((await readAdminNavCounts())["/admin/stack"]).toBeUndefined();
  });

  it("[TEC-008] the section summary counts through the visibility module", () => {
    // The module's answer (one group of one tool) must be what the summary reports.
    visibility.override = (groups) =>
      (groups as AdminGroup[])
        .slice(0, 1)
        .map((g) => ({ ...g, technologies: g.technologies.slice(0, 1) }));
    expect(techStackSummary(drawn())).toEqual({ text: "1 tool · 1 missing logo", tone: "error" });
    expect(visibility.calls).toBeGreaterThan(0);
  });

  it("[TEC-008] the nav count counts through the visibility module", () => {
    visibility.override = (groups) =>
      (groups as AdminGroup[])
        .slice(2, 3)
        .map((g) => ({ ...g, technologies: g.technologies.slice(0, 2) }));
    expect(techStackNavCount(drawn())).toEqual({ count: 2, summary: "2 tools" });
    expect(visibility.calls).toBeGreaterThan(0);
  });

  it("[TEC-075] the tech stack adds no sitemap URL and no SEO rule (OD-184)", async () => {
    // The whole sitemap and every SEO outcome are the same before and after the hooks register (not only the
    // entries whose text mentions "stack").
    const sitemapBefore = await buildSitemap("https://site.example");
    const seoBefore = await evaluateSeoRules(defaultSiteSettings());
    registerTechStackHooks({ readAdmin: async () => stack(drawn()) });
    expect(await buildSitemap("https://site.example")).toEqual(sitemapBefore);
    expect(await evaluateSeoRules(defaultSiteSettings())).toEqual(seoBefore);
    // And no module of the feature calls either registry (a source returning nothing today would pass above).
    const dir = join(process.cwd(), "src/features/tech-stack");
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !f.includes("__tests__"),
    );
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const text = readFileSync(join(dir, file), "utf8");
      expect(text, file).not.toMatch(/registerSitemapSource|registerSeoRule/);
    }
  });
});

describe("tech stack Overview source (TEC-077)", () => {
  const now = new Date("2026-12-07T12:00:00Z");

  it("[TEC-077] counts visible technologies as published items and hidden ones as drafts", async () => {
    const source = techStackOverviewSource({
      readAdmin: async () => stack(drawn()),
      now: () => now,
    });
    expect(await source.stats!()).toEqual({ publishedItems: 14, drafts: 2 });
  });

  it("[TEC-077] one danger attention row links to /admin/stack only while a visible technology has no logo", async () => {
    const source = techStackOverviewSource({
      readAdmin: async () => stack(drawn()),
      now: () => now,
    });
    expect(await source.attention!()).toEqual([
      {
        id: "tech-stack-missing-logos",
        title: "3 technologies are missing a logo",
        detail:
          "Next.js, Node.js and PostgreSQL show initials on the site until you upload an SVG.",
        actionLabel: "Upload logos",
        href: "/admin/stack",
        icon: "alert-circle",
        tone: "danger",
      },
    ]);
    const one = techStackOverviewSource({
      readAdmin: async () => stack([group("Frontend", [tech({ name: "Next.js", logoKey: null })])]),
    });
    expect((await one.attention!()).map((a) => [a.title, a.detail])).toEqual([
      [
        "1 technology is missing a logo",
        "Next.js shows initials on the site until you upload an SVG.",
      ],
    ]);
    // A hidden technology without a logo does not count; with every visible logo present there is no row.
    const none = techStackOverviewSource({
      readAdmin: async () =>
        stack([group("Frontend", [tech(), tech({ logoKey: null, visible: false })])]),
    });
    expect(await none.attention!()).toEqual([]);
  });

  it("[TEC-077] activity lists 'You saved <Name>' from updatedAt, newest first, at most 5; no completeness rule", async () => {
    const groups = [
      group("A", [
        tech({ name: "Oldest", updatedAt: "2026-01-01T12:00:00.000Z" }),
        tech({ name: "Next.js", updatedAt: "2026-12-07T10:00:00.000Z" }),
        tech({ name: "Hidden", visible: false, updatedAt: "2026-12-06T12:00:00.000Z" }),
      ]),
      group(
        "B",
        [
          tech({ name: "Figma", updatedAt: "2026-12-01T12:00:00.000Z" }),
          tech({ name: "React", updatedAt: "2026-11-01T12:00:00.000Z" }),
          tech({ name: "MCP", updatedAt: "2026-10-01T12:00:00.000Z" }),
        ],
        1,
      ),
    ];
    const source = techStackOverviewSource({
      readAdmin: async () => stack(groups),
      now: () => now,
    });
    const activity = await source.activity!();
    expect(activity.map((a) => `${a.actor} ${a.verb} ${a.subject} · ${a.relativeTime}`)).toEqual([
      "You saved Next.js · 2 hours ago",
      "You saved Hidden · 1 day ago",
      "You saved Figma · 6 days ago",
      "You saved React · 1 month ago",
      "You saved MCP · 2 months ago",
    ]);
    expect(new Set(activity.map((a) => a.id)).size).toBe(activity.length);
    expect(source.id).toBe("tech-stack");
    expect(source.checklist).toBeUndefined();
  });

  it("[TEC-008] the Overview counts published technologies through the visibility module", async () => {
    visibility.override = (groups) =>
      (groups as AdminGroup[])
        .slice(0, 1)
        .map((g) => ({ ...g, technologies: g.technologies.slice(0, 2) }));
    const source = techStackOverviewSource({
      readAdmin: async () => stack(drawn()),
      now: () => now,
    });
    expect((await source.stats!())?.publishedItems).toBe(2);
    expect(visibility.calls).toBeGreaterThan(0);
  });

  it("[TEC-077] the registered source feeds the Overview snapshot", async () => {
    clearOverviewSources();
    registerTechStackHooks({
      readAdmin: async () => stack([]),
      overview: { readAdmin: async () => stack(drawn()), now: () => now },
    });
    const snapshot = await collectOverviewData();
    expect(snapshot.stats).toMatchObject({ publishedItems: 14, drafts: 2 });
    expect(snapshot.attention.map((a) => a.id)).toEqual(["tech-stack-missing-logos"]);
    expect(snapshot.activity.filter((a) => a.id.startsWith("tech-stack-"))).toHaveLength(5);
    expect(snapshot.failedSources.stats).toEqual([]);
  });
});
