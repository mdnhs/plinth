import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AdminTestimonial, AdminTestimonials } from "../schemas/testimonials";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

// The real visibility module, watched: every consumer must count through it (TST-008). `override`, when set,
// replaces the module's answer, so a test can prove that answer is what a consumer counts.
const visibility = vi.hoisted(() => ({
  calls: 0,
  override: null as null | (<T>(list: readonly T[]) => T[]),
}));
vi.mock("../lib/visibility", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../lib/visibility")>();
  return {
    visibleTestimonials: <T extends { visible: boolean; position: number }>(list: readonly T[]) => {
      visibility.calls += 1;
      return visibility.override ? visibility.override(list) : actual.visibleTestimonials(list);
    },
  };
});

const { readAdminNavCounts, collectOverviewData, clearOverviewSources } =
  await import("@/features/admin-shell");
const { readSectionSummaries } = await import("@/features/sections");
const { buildSitemap, evaluateSeoRules } = await import("@/features/seo");
const { defaultSiteSettings } = await import("@/features/site-settings");
const { registerTestimonialHooks, testimonialsSummary, testimonialsNavCount } =
  await import("../server/registrations");
const { testimonialsOverviewSource } = await import("../server/overview");

let n = 0;
function quote(overrides: Partial<AdminTestimonial> = {}): AdminTestimonial {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    quote: "Reliable, clear in code review, and quick to pick up new tools.",
    authorName: `Person ${n}`,
    authorRole: "",
    company: "",
    initials: "",
    avatarKey: null,
    avatar: null,
    visible: true,
    position: n,
    version: 1,
    updatedAt: "2026-12-01T12:00:00.000Z",
    ...overrides,
  };
}

function list(items: AdminTestimonial[]): AdminTestimonials {
  return { items, orderVersion: 1, storageConfigured: false, storagePublicBaseUrl: null };
}

/** The drawn three (`91:1592` reads "3 quotes") plus a hidden fourth. */
function drawn(): AdminTestimonial[] {
  return [
    quote({ authorName: "Hana Sato" }),
    quote({ authorName: "Priya Desai" }),
    quote({ authorName: "Pablo Ortiz" }),
    quote({ authorName: "Hidden Person", visible: false }),
  ];
}

beforeEach(() => {
  visibility.calls = 0;
  visibility.override = null;
});

afterEach(() => {
  visibility.override = null;
});

describe("testimonials slice hooks", () => {
  it("[TST-076] the Sections summary reads '1 quote' / 'N quotes' over the visible testimonials", () => {
    expect(testimonialsSummary(drawn())).toEqual({ text: "3 quotes" });
    expect(testimonialsSummary([quote(), quote({ visible: false })])).toEqual({ text: "1 quote" });
    expect(testimonialsSummary([])).toEqual({ text: "0 quotes" });
  });

  it("[TST-076] the nav count is the visible count with the line 'N quotes', left out with none visible", () => {
    expect(testimonialsNavCount(drawn())).toEqual({ count: 3, summary: "3 quotes" });
    expect(testimonialsNavCount([quote()])).toEqual({ count: 1, summary: "1 quote" });
    expect(testimonialsNavCount([quote({ visible: false })])).toBeNull();
  });

  it("[TST-076] the registered hooks feed the Sections row and the admin nav count", async () => {
    registerTestimonialHooks({ readAdmin: async () => list(drawn()) });
    expect((await readSectionSummaries()).testimonials).toEqual({ text: "3 quotes" });
    expect((await readAdminNavCounts())["/admin/testimonials"]).toEqual({
      count: 3,
      summary: "3 quotes",
    });
    registerTestimonialHooks({ readAdmin: async () => list([quote({ visible: false })]) });
    expect((await readAdminNavCounts())["/admin/testimonials"]).toBeUndefined();
    expect((await readSectionSummaries()).testimonials).toEqual({ text: "0 quotes" });
  });

  it("[TST-008] the section summary counts through the visibility module", () => {
    // The module's answer (one testimonial, not the three visible ones) must be what the summary reports.
    visibility.override = (items) => items.slice(0, 1);
    expect(testimonialsSummary(drawn())).toEqual({ text: "1 quote" });
    expect(visibility.calls).toBeGreaterThan(0);
  });

  it("[TST-008] the nav count counts through the visibility module", () => {
    visibility.override = (items) => items.slice(0, 2);
    expect(testimonialsNavCount(drawn())).toEqual({ count: 2, summary: "2 quotes" });
    expect(visibility.calls).toBeGreaterThan(0);
  });

  it("[TST-075] the feature adds no sitemap URL, no SEO rule and no JSON-LD (OD-234)", async () => {
    // The whole sitemap and every SEO outcome are the same before and after the hooks register.
    const sitemapBefore = await buildSitemap("https://site.example");
    const seoBefore = await evaluateSeoRules(defaultSiteSettings());
    registerTestimonialHooks({ readAdmin: async () => list(drawn()) });
    expect(await buildSitemap("https://site.example")).toEqual(sitemapBefore);
    expect(await evaluateSeoRules(defaultSiteSettings())).toEqual(seoBefore);
    // And no module of the feature calls either registry or builds structured data.
    const dir = join(process.cwd(), "src/features/testimonials");
    const files = readdirSync(dir, { recursive: true, encoding: "utf8" }).filter(
      (f) => /\.(ts|tsx)$/.test(f) && !f.includes("__tests__"),
    );
    expect(files.length).toBeGreaterThan(10);
    for (const file of files) {
      const text = readFileSync(join(dir, file), "utf8");
      expect(text, file).not.toMatch(
        /registerSitemapSource|registerSeoRule|application\/ld\+json|jsonLd|schema\.org/i,
      );
    }
  });
});

describe("testimonials Overview source (TST-077)", () => {
  const now = new Date("2026-12-07T12:00:00Z");
  const items = [
    quote({ authorName: "Hana Sato", updatedAt: "2026-12-07T10:00:00.000Z" }),
    quote({ authorName: "Hidden Person", visible: false, updatedAt: "2026-12-06T12:00:00.000Z" }),
    quote({ authorName: "Priya Desai", updatedAt: "2026-12-01T12:00:00.000Z" }),
    quote({ authorName: "Pablo Ortiz", updatedAt: "2026-11-01T12:00:00.000Z" }),
    quote({ authorName: "Fifth Person", updatedAt: "2026-10-01T12:00:00.000Z" }),
    quote({ authorName: "Oldest Person", updatedAt: "2026-01-01T12:00:00.000Z" }),
  ];
  const source = (all = items) =>
    testimonialsOverviewSource({ readAdmin: async () => list(all), now: () => now });

  it("[TST-077] counts visible testimonials as published items and hidden ones as drafts", async () => {
    expect(await source().stats!()).toEqual({ publishedItems: 5, drafts: 1 });
  });

  it("[TST-077] one completeness check '2+ testimonials' linking /admin/testimonials, done at two visible", async () => {
    expect(await source().checklist!()).toEqual([
      {
        id: "testimonials-two-visible",
        label: "2+ testimonials",
        done: true,
        href: "/admin/testimonials",
      },
    ]);
    const one = [quote(), quote({ visible: false }), quote({ visible: false })];
    expect((await source(one).checklist!())[0]!.done).toBe(false);
    expect((await source([]).checklist!())[0]!.done).toBe(false);
  });

  it('[TST-077] activity lists "You saved <Name>\'s testimonial" from updatedAt, newest first, at most 5, hidden included', async () => {
    const activity = await source().activity!();
    expect(activity.map((a) => `${a.actor} ${a.verb} ${a.subject} · ${a.relativeTime}`)).toEqual([
      "You saved Hana Sato's testimonial · 2 hours ago",
      "You saved Hidden Person's testimonial · 1 day ago",
      "You saved Priya Desai's testimonial · 6 days ago",
      "You saved Pablo Ortiz's testimonial · 1 month ago",
      "You saved Fifth Person's testimonial · 2 months ago",
    ]);
    expect(activity.every((a) => a.icon === "note-edit")).toBe(true);
    expect(new Set(activity.map((a) => a.id)).size).toBe(activity.length);
  });

  it("[TST-077] the source has no attention rows", () => {
    const s = source();
    expect(s.id).toBe("testimonials");
    expect(s.attention).toBeUndefined();
  });

  it("[TST-008] the Overview stats and checklist count through the visibility module", async () => {
    // The module's answer (one testimonial, not the five visible ones) must be what the Overview reports.
    visibility.override = (all) => all.slice(0, 1);
    expect((await source().stats!())?.publishedItems).toBe(1);
    expect((await source().checklist!())[0]!.done).toBe(false);
    expect(visibility.calls).toBeGreaterThan(1);
  });

  it("[TST-077] the registered source feeds the Overview snapshot", async () => {
    clearOverviewSources();
    registerTestimonialHooks({
      readAdmin: async () => list([]),
      overview: { readAdmin: async () => list(items), now: () => now },
    });
    const snapshot = await collectOverviewData();
    expect(snapshot.stats).toMatchObject({ publishedItems: 5, drafts: 1 });
    expect(snapshot.activity.filter((a) => a.id.startsWith("testimonials-"))).toHaveLength(5);
    expect(snapshot.checklist).toEqual([
      expect.objectContaining({ label: "2+ testimonials", done: true }),
    ]);
    expect(snapshot.attention).toEqual([]);
    expect(snapshot.failedSources.stats).toEqual([]);
  });
});
