import { describe, expect, it, vi } from "vitest";
import type { PublicEducation } from "../schemas/education";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { getRenderedSections } = await import("@/features/sections");
const { registerEducationHooks } = await import("../server/registrations");

const readLayout = async () => ({
  sections: [{ type: "education" as const, visible: true }],
  version: 1,
  updatedAt: null,
});

describe("education section presence", () => {
  it("[PGS-063] the registered provider puts Education in the rendered sections while an entry is visible", async () => {
    registerEducationHooks({ readVisible: async () => [{ degree: "BSc" } as PublicEducation] });
    expect(await getRenderedSections({ readLayout })).toEqual([
      { id: "education", label: "Education" },
    ]);
    registerEducationHooks({ readVisible: async () => [] });
    expect(await getRenderedSections({ readLayout })).toEqual([]);
  });
});
