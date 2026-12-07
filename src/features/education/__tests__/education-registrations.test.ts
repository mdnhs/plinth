import { beforeAll, describe, expect, it, vi } from "vitest";
import type { AdminEducation, PublicEducation } from "../schemas/education";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

// The real visibility module, watched: the Overview source must count through it (EDU-008).
// `override`, when set, replaces the module's answer, so a test can prove that answer is what a consumer counts.
const visibility = vi.hoisted(() => ({
  calls: 0,
  override: null as null | (<T>(list: readonly T[]) => T[]),
}));
vi.mock("../lib/visibility", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/visibility")>();
  return {
    visibleEducation: <T extends { visible: boolean; position: number }>(list: readonly T[]) => {
      visibility.calls += 1;
      return visibility.override ? visibility.override(list) : actual.visibleEducation(list);
    },
  };
});

const adminShell = await import("@/features/admin-shell");
const { readAdminNavCounts, collectOverviewData, clearOverviewSources } = adminShell;
const { readSectionSummaries } = await import("@/features/sections");
const { buildSitemap, evaluateSeoRules } = await import("@/features/seo");
const { defaultSiteSettings } = await import("@/features/site-settings");
const { registerEducationHooks, educationSummaryText } = await import("../server/registrations");
const { educationOverviewSource } = await import("../server/overview");

function visibleEntry(degree: string): PublicEducation {
  return {
    type: "degree",
    degree,
    institution: "Westbrook Institute of Technology",
    location: "Lisbon, Portugal",
    startYear: 2019,
    endYear: 2023,
    result: "",
    logo: null,
  };
}

let n = 0;
function adminEntry(overrides: Partial<AdminEducation>): AdminEducation {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    type: "degree",
    degree: `Entry ${n}`,
    institution: "Westbrook Institute of Technology",
    location: "",
    startYear: 2019,
    endYear: 2023,
    result: "",
    logoKey: null,
    logo: null,
    visible: true,
    position: n,
    version: 1,
    updatedAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

describe("education slice hooks", () => {
  beforeAll(() => {
    registerEducationHooks({
      readVisible: async () => [visibleEntry("BSc"), visibleEntry("MSc")],
    });
  });

  it("[EDU-076] the Education section summary reads 'N entries' for the visible entries", async () => {
    expect((await readSectionSummaries()).education).toEqual({ text: "2 entries" });
  });

  it("[EDU-076] the summary reads '1 entry' for one visible entry", () => {
    expect(educationSummaryText([visibleEntry("BSc")])).toBe("1 entry");
    expect(educationSummaryText([])).toBe("0 entries");
  });

  it("[EDU-076] the admin sidebar and the mobile Content row get the visible count and summary", async () => {
    expect((await readAdminNavCounts())["/admin/education"]).toEqual({
      count: 2,
      summary: "2 entries",
    });
  });

  it("[EDU-076] with no visible entry the nav count is left out", async () => {
    registerEducationHooks({ readVisible: async () => [] });
    expect((await readAdminNavCounts())["/admin/education"]).toBeUndefined();
    expect((await readSectionSummaries()).education).toEqual({ text: "0 entries" });
    registerEducationHooks({
      readVisible: async () => [visibleEntry("BSc"), visibleEntry("MSc")],
    });
  });

  it("[EDU-075] Education adds no sitemap URL and no SEO rule (OD-166, OD-168)", async () => {
    const entries = await buildSitemap("https://site.example");
    expect(entries.map((e) => e.url).filter((url) => url.includes("education"))).toEqual([]);
    const { issues } = await evaluateSeoRules(defaultSiteSettings());
    expect(issues.map((i) => i.id).filter((id) => id.includes("education"))).toEqual([]);
  });
});

describe("education Overview source (EDU-077)", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  const items: AdminEducation[] = [
    adminEntry({ degree: "BSc in CSE", updatedAt: "2026-12-07T10:00:00.000Z" }),
    adminEntry({ degree: "Hidden course", visible: false, updatedAt: "2026-12-06T12:00:00.000Z" }),
    adminEntry({ degree: "  ", updatedAt: "2026-12-01T12:00:00.000Z" }),
    adminEntry({ degree: "MSc", updatedAt: "2026-11-01T12:00:00.000Z" }),
    adminEntry({ degree: "Certificate A", updatedAt: "2026-10-01T12:00:00.000Z" }),
    adminEntry({ degree: "Oldest", updatedAt: "2026-01-01T12:00:00.000Z" }),
  ];
  const readAdminList = async () => ({
    items,
    orderVersion: 1,
    storageConfigured: false,
    storagePublicBaseUrl: null,
  });
  const source = () => educationOverviewSource({ readAdminList, now: () => now });

  it("[EDU-077] counts visible entries as published items and hidden entries as drafts", async () => {
    expect(await source().stats!()).toEqual({ publishedItems: 5, drafts: 1 });
  });

  it("[EDU-008] the Overview counts published entries through the visibility module", async () => {
    visibility.calls = 0;
    // The module's answer (two entries, not the five visible ones) must be what the Overview reports.
    visibility.override = (list) => list.slice(0, 2);
    try {
      expect((await source().stats!())?.publishedItems).toBe(2);
    } finally {
      visibility.override = null;
    }
    expect(visibility.calls).toBeGreaterThan(0);
  });

  it("[EDU-077] activity lists 'You saved <Degree>' from updatedAt, newest first, at most 5", async () => {
    const activity = await source().activity!();
    expect(activity.map((a) => `${a.actor} ${a.verb} ${a.subject} · ${a.relativeTime}`)).toEqual([
      "You saved BSc in CSE · 2 hours ago",
      "You saved Hidden course · 1 day ago",
      "You saved Untitled entry · 6 days ago",
      "You saved MSc · 1 month ago",
      "You saved Certificate A · 2 months ago",
    ]);
    expect(new Set(activity.map((a) => a.id)).size).toBe(activity.length);
  });

  it("[EDU-077] the source has no attention rows and no completeness rule", () => {
    const s = source();
    expect(s.id).toBe("education");
    expect(s.attention).toBeUndefined();
    expect(s.checklist).toBeUndefined();
  });

  it("[EDU-077] the registered source feeds the Overview snapshot", async () => {
    clearOverviewSources();
    registerEducationHooks({
      readVisible: async () => [],
      overview: { readAdminList, now: () => now },
    });
    const snapshot = await collectOverviewData();
    expect(snapshot.stats).toMatchObject({ publishedItems: 5, drafts: 1 });
    expect(snapshot.activity.filter((a) => a.id.startsWith("education-"))).toHaveLength(5);
    expect(snapshot.attention).toEqual([]);
    expect(snapshot.failedSources.stats).toEqual([]);
  });
});
