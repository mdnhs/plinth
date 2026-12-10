import { beforeAll, describe, expect, it, vi } from "vitest";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { AdminExperienceListItem, PublicExperience } from "../schemas/experience";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));

const adminShell = await import("@/features/admin-shell");
const { readAdminNavCounts } = adminShell;
const { resolveCurrentCompany, resolveHeroProofStats } = await import("@/features/profile");
const { readSectionSummaries } = await import("@/features/sections");
const { buildSitemap, evaluateSeoRules } = await import("@/features/seo");
const { defaultSiteSettings } = await import("@/features/site-settings");
const {
  registerExperienceHooks,
  experienceSummaryText,
  experienceSitemapEntries,
  currentRoleOf,
  yearsBuildingStat,
  productCompaniesStat,
  EXPERIENCE_YEARS_STAT_ORDER,
  EXPERIENCE_COMPANIES_STAT_ORDER,
} = await import("../server/registrations");
const { experienceOverviewSource, registerExperienceOverview } = await import("../server/overview");
const { experienceGalleryAltRule } = await import("../server/seo-rules");

let n = 0;
function photo(caption: string) {
  n += 1;
  return {
    id: `p${n}`,
    url: `https://media.example/p${n}.webp`,
    variants: [],
    width: 1600,
    height: 1000,
    caption,
  };
}

function published(overrides: Partial<PublicExperience>): PublicExperience {
  return {
    id: `00000000-0000-4000-8000-00000000000${(n += 1) % 10}`,
    slug: "acme",
    role: "Engineer",
    company: "Acme",
    location: "",
    employmentType: "full-time",
    startMonth: "2024-03",
    endMonth: "2025-01",
    isCurrent: false,
    logo: null,
    summary: "Summary.",
    details: structuredClone(EMPTY_RICH_TEXT),
    detailsText: "",
    skills: [],
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageUrl: null,
    showOnHomepage: true,
    showDetailsLink: true,
    mediaBaseUrl: null,
    publishedAt: "2026-02-01T10:00:00.000Z",
    updatedAt: "2026-02-01T10:00:00.000Z",
    ...overrides,
  };
}

const ROLES: PublicExperience[] = [
  published({
    slug: "tripwell",
    company: "Tripwell",
    isCurrent: true,
    endMonth: null,
    publishedAt: "2026-03-04T05:06:07.000Z",
    gallery: [photo(""), photo("Team offsite"), photo(" "), photo("")],
  }),
  published({ slug: "skyvoya", company: "Skyvoya", gallery: [photo("")] }),
  published({ slug: "no-detail", company: "Quiet Co", showDetailsLink: false }),
];

describe("experience slice hooks", () => {
  beforeAll(() => {
    registerExperienceHooks({ readPublished: async () => ROLES });
  });

  it("[EXP-076] the sitemap lists /experience and every public detail URL with lastModified = publishedAt", async () => {
    const entries = await buildSitemap("https://site.example");
    expect(entries).toContainEqual({ url: "https://site.example/experience" });
    expect(entries).toContainEqual({
      url: "https://site.example/experience/tripwell",
      lastModified: new Date("2026-03-04T05:06:07.000Z"),
    });
    expect(entries).toContainEqual({
      url: "https://site.example/experience/skyvoya",
      lastModified: new Date("2026-02-01T10:00:00.000Z"),
    });
    // A role whose detail page is off has no public detail URL.
    expect(entries.map((e) => e.url)).not.toContain("https://site.example/experience/no-detail");
  });

  it("[EXP-077] the gallery alt rule reports how many published gallery images have no caption, per company", async () => {
    const { issues } = await evaluateSeoRules(defaultSiteSettings());
    expect(issues).toContainEqual({
      id: "experience-gallery-alt",
      severity: "warning",
      title: "4 gallery images have no alt text",
      detail: "Helps image search and screen readers. Tripwell (3), Skyvoya (1).",
      fixHref: "/admin/experience",
      fixLabel: "Add alt text",
    });
  });

  it("[EXP-077] the gallery alt rule passes when every gallery image has a caption and uses the singular for one", () => {
    expect(experienceGalleryAltRule([published({ gallery: [photo("Booth")] })]).passed).toBe(true);
    const one = experienceGalleryAltRule([published({ company: "Solo", gallery: [photo("")] })]);
    expect(one).toMatchObject({ passed: false, title: "1 gallery image has no alt text" });
  });

  it("[EXP-078] the Experience section summary reads 'N roles · M current'", async () => {
    expect((await readSectionSummaries()).experience).toEqual({ text: "3 roles · 1 current" });
    expect(experienceSummaryText([ROLES[0]!])).toBe("1 role · 1 current");
  });

  it("[EXP-078] the admin sidebar and Content sheet get the published role count and summary", async () => {
    expect((await readAdminNavCounts())["/admin/experience"]).toEqual({
      count: 3,
      summary: "3 roles · 1 current",
    });
  });

  it("[EXP-079] the current role provider gives the company of the first published current role", async () => {
    expect(await resolveCurrentCompany()).toBe("Tripwell");
  });

  it("[EXP-076] the sitemap lists /experience only while a published role is shown on the homepage (EXP-069)", () => {
    const hidden = published({ slug: "hidden", showOnHomepage: false });
    expect(experienceSitemapEntries([hidden]).map((e) => e.path)).toEqual(["/experience/hidden"]);
    expect(experienceSitemapEntries([])).toEqual([]);
    const shown = published({ slug: "shown" });
    expect(experienceSitemapEntries([hidden, shown]).map((e) => e.path)).toEqual([
      "/experience",
      "/experience/hidden",
      "/experience/shown",
    ]);
  });

  it("[EXP-089] the hero's current role never comes from a role hidden from the homepage", () => {
    const secret = published({ company: "Secret Co", isCurrent: true, showOnHomepage: false });
    const open = published({ company: "Open Co", isCurrent: true });
    expect(currentRoleOf([secret, open])).toEqual({ company: "Open Co" });
    expect(currentRoleOf([secret])).toBeNull();
  });
});

describe("experience Overview source (EXP-080)", () => {
  const { collectOverviewData, clearOverviewSources } = adminShell;
  const now = new Date("2026-12-05T12:00:00Z");
  const item = (over: Partial<AdminExperienceListItem>): AdminExperienceListItem => ({
    id: "00000000-0000-4000-8000-000000000001",
    slug: "acme",
    status: "published",
    position: 0,
    role: "Engineer",
    company: "Acme",
    location: "",
    startMonth: "2024-03",
    endMonth: null,
    isCurrent: true,
    logoKey: null,
    logoVariants: [],
    hasDraft: false,
    showDetailsLink: true,
    version: 1,
    publishedAt: new Date("2026-12-01T12:00:00Z"),
    draftUpdatedAt: null,
    updatedAt: new Date("2026-12-01T12:00:00Z"),
    ...over,
  });
  const items: AdminExperienceListItem[] = [
    item({
      id: "00000000-0000-4000-8000-0000000000a1",
      role: "Senior Engineer",
      company: "Kestrel",
    }),
    item({
      id: "00000000-0000-4000-8000-0000000000a2",
      role: "Engineer",
      company: "Halcyon",
      hasDraft: true,
      draftUpdatedAt: new Date("2026-12-05T10:00:00Z"),
      publishedAt: new Date("2026-11-01T12:00:00Z"),
    }),
    item({
      id: "00000000-0000-4000-8000-0000000000a3",
      status: "draft",
      role: "Intern",
      company: "Tripwell",
      hasDraft: true,
      publishedAt: null,
      draftUpdatedAt: new Date("2026-12-04T12:00:00Z"),
    }),
  ];
  const source = () =>
    experienceOverviewSource({
      readAdminList: async () => ({
        items,
        orderVersion: 1,
        storagePublicBaseUrl: null,
        storageConfigured: false,
      }),
      now: () => now,
    });

  it("[EXP-080] counts published roles and drafts (never-published roles and saved drafts of live roles)", async () => {
    expect(await source().stats!()).toEqual({ publishedItems: 2, drafts: 2 });
  });

  it("[EXP-080] each draft needs attention with Continue to its editor", async () => {
    expect(await source().attention!()).toEqual([
      {
        id: "experience-draft-00000000-0000-4000-8000-0000000000a2",
        title: "Engineer · Halcyon has unpublished changes",
        detail: "Saved 2 hours ago. Publish to update the live role.",
        actionLabel: "Continue",
        href: "/admin/experience/00000000-0000-4000-8000-0000000000a2",
        icon: "briefcase-01",
      },
      {
        id: "experience-draft-00000000-0000-4000-8000-0000000000a3",
        title: "Intern · Tripwell is a draft",
        detail: "Saved 1 day ago. Not on the site until you publish it.",
        actionLabel: "Continue",
        href: "/admin/experience/00000000-0000-4000-8000-0000000000a3",
        icon: "briefcase-01",
      },
    ]);
  });

  it("[EXP-080] activity lists publishes and saved drafts, newest first", async () => {
    const activity = await source().activity!();
    expect(activity.map((a) => `${a.actor} ${a.verb} ${a.subject} · ${a.relativeTime}`)).toEqual([
      "You saved a draft of Engineer · Halcyon · 2 hours ago",
      "You saved a draft of Intern · Tripwell · 1 day ago",
      "You published Senior Engineer · Kestrel · 4 days ago",
      "You published Engineer · Halcyon · 1 month ago",
    ]);
    expect(new Set(activity.map((a) => a.id)).size).toBe(activity.length);
  });

  it("[EXP-080] the completeness checklist has the 3 published roles rule", async () => {
    expect(await source().checklist!()).toEqual([
      {
        id: "experience-three-roles",
        label: "3 experience roles published",
        done: false,
        href: "/admin/experience",
      },
    ]);
  });

  it("[EXP-080] the registered source feeds the Overview snapshot (stats, attention, activity)", async () => {
    clearOverviewSources();
    registerExperienceOverview({
      readAdminList: async () => ({
        items,
        orderVersion: 1,
        storagePublicBaseUrl: null,
        storageConfigured: false,
      }),
      now: () => now,
    });
    const snapshot = await collectOverviewData();
    expect(snapshot.stats).toMatchObject({ publishedItems: 2, drafts: 2 });
    expect(snapshot.attention).toHaveLength(2);
    expect(snapshot.activity).toHaveLength(4);
    expect(snapshot.failedSources.stats).toEqual([]);
  });
});

describe("experience hooks and Next prerender aborts", () => {
  it("[EXP-077] the gallery alt rule lets a prerender abort propagate instead of logging it as a read failure", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const abort = Object.assign(new Error('"use cache" called after prerender ended'), {
      digest: "HANGING_PROMISE_REJECTION",
    });
    registerExperienceHooks({ readPublished: () => Promise.reject(abort) });
    await expect(evaluateSeoRules(defaultSiteSettings())).rejects.toMatchObject({
      digest: "HANGING_PROMISE_REJECTION",
    });
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});

describe("experience hero proof stats (EXP-092)", () => {
  const now = new Date("2026-12-08T00:00:00.000Z");

  it("[EXP-092] years building: whole years from the earliest shown role to now, as the drawn '4 yrs'", () => {
    const stat = yearsBuildingStat(
      [
        published({ startMonth: "2022-12", endMonth: "2024-01" }),
        published({ startMonth: "2024-02", endMonth: null, isCurrent: true }),
      ],
      now,
    );
    // Dec 2022 to Dec 2026 inclusive is 49 months: 4 whole years.
    expect(stat).toEqual({ value: "4 yrs", label: "building for the web" });
  });

  it("[EXP-092] years building: 1 yr is singular, under a year is hidden, a hidden role never counts", () => {
    expect(yearsBuildingStat([published({ startMonth: "2025-12", isCurrent: true, endMonth: null })], now)).toEqual({
      value: "1 yr",
      label: "building for the web",
    });
    expect(yearsBuildingStat([published({ startMonth: "2026-06", isCurrent: true, endMonth: null })], now)).toBeNull();
    expect(
      yearsBuildingStat(
        [
          published({ startMonth: "2010-01", showOnHomepage: false }),
          published({ startMonth: "2024-12", endMonth: null, isCurrent: true }),
        ],
        now,
      ),
    ).toEqual({ value: "2 yrs", label: "building for the web" });
    expect(yearsBuildingStat([], now)).toBeNull();
  });

  it("[EXP-092] product companies: distinct shown companies, case and spacing ignored, singular at 1, hidden at 0", () => {
    expect(
      productCompaniesStat([
        published({ company: "Tripwell" }),
        published({ company: " tripwell " }),
        published({ company: "Skyvoya" }),
        published({ company: "Secret", showOnHomepage: false }),
        published({ company: "  " }),
      ]),
    ).toEqual({ value: "2", label: "product companies" });
    expect(productCompaniesStat([published({ company: "Acme" })])).toEqual({
      value: "1",
      label: "product company",
    });
    expect(productCompaniesStat([])).toBeNull();
  });

  it("[EXP-092] the registered sources sit before GitHub (order 1 and 2) and read the published roles", async () => {
    registerExperienceHooks({
      readPublished: async () => [
        published({ startMonth: "2022-12", company: "Tripwell" }),
        published({ startMonth: "2024-02", company: "Skyvoya" }),
      ],
      now: () => now,
    });
    const stats = await resolveHeroProofStats();
    expect(stats.map((s) => s.label)).toContain("building for the web");
    expect(stats.map((s) => s.label)).toContain("product companies");
    expect(EXPERIENCE_YEARS_STAT_ORDER).toBeLessThan(EXPERIENCE_COMPANIES_STAT_ORDER);
    expect(EXPERIENCE_COMPANIES_STAT_ORDER).toBeLessThan(3);
  });
});
