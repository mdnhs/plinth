import { describe, expect, it, vi } from "vitest";
import type { TestimonialPayload } from "../server/public-view";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { getRenderedSections, navbarSectionsOf } = await import("@/features/sections");
const { registerTestimonialHooks } = await import("../server/registrations");

const readLayout = async () => ({
  sections: [
    { type: "projects" as const, visible: true },
    { type: "testimonials" as const, visible: true },
  ],
  version: 1,
  updatedAt: null,
});

describe("testimonials section presence", () => {
  it("[TST-060] the registered provider puts Testimonials in the rendered sections while one is visible", async () => {
    registerTestimonialHooks({ readHome: async () => [{ name: "Hana Sato" } as TestimonialPayload] });
    expect(await getRenderedSections({ readLayout })).toEqual([
      { id: "testimonials", label: "Testimonials" },
    ]);
    registerTestimonialHooks({ readHome: async () => [] });
    expect(await getRenderedSections({ readLayout })).toEqual([]);
  });

  it("[TST-027] a rendered Testimonials section has no navbar or footer menu item", async () => {
    registerTestimonialHooks({ readHome: async () => [{ name: "Hana Sato" } as TestimonialPayload] });
    expect(navbarSectionsOf(await getRenderedSections({ readLayout }))).toEqual([]);
  });
});
