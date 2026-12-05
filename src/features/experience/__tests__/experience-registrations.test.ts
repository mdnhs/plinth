import { beforeAll, describe, expect, it, vi } from "vitest";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { PublicExperience } from "../schemas/experience";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));

const { readAdminNavCounts } = await import("@/features/admin-shell");
const { resolveCurrentCompany } = await import("@/features/profile");
const { readSectionSummaries } = await import("@/features/sections");
const { buildSitemap, evaluateSeoRules } = await import("@/features/seo");
const { defaultSiteSettings } = await import("@/features/site-settings");
const { registerExperienceHooks, experienceSummaryText } = await import("../server/registrations");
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
    registerExperienceHooks({ readPublished: async () => ROLES, countRoles: async () => 4 });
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

  it("[EXP-078] the admin sidebar and Content sheet get the role count and summary", async () => {
    expect((await readAdminNavCounts())["/admin/experience"]).toEqual({
      count: 4,
      summary: "3 roles · 1 current",
    });
  });

  it("[EXP-079] the current role provider gives the company of the first published current role", async () => {
    expect(await resolveCurrentCompany()).toBe("Tripwell");
  });
});
