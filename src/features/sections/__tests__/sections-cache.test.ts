import { beforeEach, describe, expect, it, vi } from "vitest";
import { cacheTags } from "@/server/cache";
import type { HomepageLayout } from "../schemas/sections";

const cacheTag = vi.fn();
const cacheLife = vi.fn();
const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({
  cacheTag: (...a: unknown[]) => cacheTag(...a),
  cacheLife: (...a: unknown[]) => cacheLife(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));

const fakeDb = { fake: true };
vi.mock("@/server/db/client", () => ({ getDb: () => fakeDb }));

const sample: HomepageLayout = {
  sections: [
    { type: "experience", visible: true },
    { type: "github", visible: true },
    { type: "projects", visible: true },
    { type: "stack", visible: true },
    { type: "education", visible: true },
    { type: "blog", visible: true },
  ],
  version: 2,
  updatedAt: new Date(0),
};

const readHomepageLayout = vi.fn<(db: unknown) => Promise<HomepageLayout>>(async () => sample);
const writeHomepageLayout = vi.fn<(db: unknown, input: unknown) => Promise<HomepageLayout>>(
  async () => ({ ...sample, version: 3 }),
);

vi.mock("../server/queries", async (original) => ({
  ...(await original<typeof import("../server/queries")>()),
  readHomepageLayout: (db: unknown) => readHomepageLayout(db),
  writeHomepageLayout: (db: unknown, input: unknown) => writeHomepageLayout(db, input),
}));

const { getHomepageLayout, updateHomepageLayout } = await import("../server/service");
const { RevalidateFailedError } = await import("@/server/cache");
const { VersionConflictError } = await import("@/server/errors");

beforeEach(() => {
  vi.clearAllMocks();
  revalidateTag.mockReset();
});

describe("sections cache wiring", () => {
  it("[SEC-003] getHomepageLayout is tagged homepage-layout with max lifetime", async () => {
    expect(await getHomepageLayout()).toBe(sample);
    expect(cacheTag).toHaveBeenCalledWith(cacheTags.homepageLayout);
    expect(cacheLife).toHaveBeenCalledWith("max");
    expect(readHomepageLayout).toHaveBeenCalledWith(fakeDb);
  });

  it("[SEC-023] updateHomepageLayout revalidates homepage-layout after writing", async () => {
    const order: string[] = [];
    writeHomepageLayout.mockImplementationOnce(async () => {
      order.push("write");
      return { ...sample, version: 3 };
    });
    revalidateTag.mockImplementation((tag: string) => order.push(`revalidate:${tag}`));

    const result = await updateHomepageLayout({ sections: sample.sections, version: 2 });
    order.push("returned");
    expect(result.version).toBe(3);
    expect(order).toEqual(["write", "revalidate:homepage-layout", "returned"]);
    expect(revalidateTag).toHaveBeenCalledWith("homepage-layout", { expire: 0 });
  });

  it("[SEC-023] stale version skips revalidation; cache failure rejects with RevalidateFailedError", async () => {
    writeHomepageLayout.mockRejectedValueOnce(new VersionConflictError());
    await expect(
      updateHomepageLayout({ sections: sample.sections, version: 1 }),
    ).rejects.toBeInstanceOf(VersionConflictError);
    expect(revalidateTag).not.toHaveBeenCalled();

    vi.spyOn(console, "error").mockImplementation(() => {});
    revalidateTag.mockImplementation(() => {
      throw new Error("cache down");
    });
    await expect(
      updateHomepageLayout({ sections: sample.sections, version: 2 }),
    ).rejects.toBeInstanceOf(RevalidateFailedError);
  });
});

