import { describe, expect, it, vi } from "vitest";
import type { PublicTechStack } from "../schemas/tech-stack";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { getRenderedSections } = await import("@/features/sections");
const { registerTechStackHooks } = await import("../server/registrations");

const readLayout = async () => ({
  sections: [{ type: "stack" as const, visible: true }],
  version: 1,
  updatedAt: null,
});

const display = {
  autoScroll: false,
  showNames: true,
  grayscaleUntilHover: false,
  scrollSpeed: "slow" as const,
};

describe("tech stack section presence", () => {
  it("[PGS-063] the registered provider puts Stack in the rendered sections while a visible group has items", async () => {
    const stack: PublicTechStack = {
      groups: [{ name: "Frontend", items: [{ name: "Next.js", monogram: "N", logo: null }] }],
      display,
    };
    registerTechStackHooks({ readHome: async () => stack });
    expect(await getRenderedSections({ readLayout })).toEqual([{ id: "stack", label: "Stack" }]);
    registerTechStackHooks({ readHome: async () => ({ groups: [], display }) });
    expect(await getRenderedSections({ readLayout })).toEqual([]);
  });
});
