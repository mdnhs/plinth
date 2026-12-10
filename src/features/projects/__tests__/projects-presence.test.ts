import { describe, expect, it, vi } from "vitest";
import type { PublicProject } from "../schemas/project";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));

const { getRenderedSections } = await import("@/features/sections");
const { projectsSectionPresent, registerProjectHooks } = await import("../server/registrations");

const project = (showOnHomepage: boolean, featured = false) =>
  ({ showOnHomepage, featured, showCaseStudy: false }) as PublicProject;
const readLayout = async () => ({
  sections: [{ type: "projects" as const, visible: true }],
  version: 1,
  updatedAt: null,
});

describe("projects section presence", () => {
  it("[PGS-063] the section is present while a published project is shown (as the home list, PRJ-014)", () => {
    expect(projectsSectionPresent([project(false, true), project(true)])).toBe(true);
    expect(projectsSectionPresent([project(false, true)])).toBe(false);
    expect(projectsSectionPresent([])).toBe(false);
  });

  it("[PGS-063] the registered provider puts Projects in the rendered sections from the published projects", async () => {
    registerProjectHooks({ readPublished: async () => [project(true)] });
    expect(await getRenderedSections({ readLayout })).toEqual([
      { id: "projects", label: "Projects" },
    ]);
    registerProjectHooks({ readPublished: async () => [project(false)] });
    expect(await getRenderedSections({ readLayout })).toEqual([]);
  });
});
