import { describe, expect, it, vi } from "vitest";
import type { BlogRowData } from "../lib/row";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { getRenderedSections } = await import("@/features/sections");
const { registerBlogHooks } = await import("../server/registrations");

const readLayout = async () => ({
  sections: [{ type: "blog" as const, visible: true }],
  version: 1,
  updatedAt: null,
});

describe("blog section presence", () => {
  it("[PGS-063] the registered provider puts Blog in the rendered sections while a post is on the home page", async () => {
    registerBlogHooks({ readHome: async () => ({ posts: [{ slug: "post" } as BlogRowData] }) });
    expect(await getRenderedSections({ readLayout })).toEqual([{ id: "blog", label: "Blog" }]);
    registerBlogHooks({ readHome: async () => ({ posts: [] }) });
    expect(await getRenderedSections({ readLayout })).toEqual([]);
  });
});
