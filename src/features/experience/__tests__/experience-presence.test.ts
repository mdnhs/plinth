import { describe, expect, it, vi } from "vitest";
import type { PublicExperience } from "../schemas/experience";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));

const { getRenderedSections } = await import("@/features/sections");
const { experienceSectionPresent, registerExperienceHooks } =
  await import("../server/registrations");

const role = (showOnHomepage: boolean) => ({ showOnHomepage }) as PublicExperience;
const readLayout = async () => ({
  sections: [{ type: "experience" as const, visible: true }],
  version: 1,
  updatedAt: null,
});

describe("experience section presence", () => {
  it("[PGS-063] the section is present while a published role is shown on the homepage", () => {
    expect(experienceSectionPresent([role(false), role(true)])).toBe(true);
    expect(experienceSectionPresent([role(false)])).toBe(false);
    expect(experienceSectionPresent([])).toBe(false);
  });

  it("[PGS-063] the registered provider puts Experience in the rendered sections from the published roles", async () => {
    registerExperienceHooks({ readPublished: async () => [role(true)] });
    expect(await getRenderedSections({ readLayout })).toEqual([
      { id: "experience", label: "Experience" },
    ]);
    registerExperienceHooks({ readPublished: async () => [role(false)] });
    expect(await getRenderedSections({ readLayout })).toEqual([]);
  });
});
