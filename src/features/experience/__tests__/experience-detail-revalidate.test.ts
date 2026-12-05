import { beforeEach, describe, expect, it, vi } from "vitest";

const revalidateSpy = vi.fn();
const commitSpy = vi.fn<(tags: string[], work: () => Promise<unknown>) => Promise<string>>(
  async () => "done",
);

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidatePath: (...args: unknown[]) => revalidateSpy(...args),
}));
vi.mock("@/server/cache", async () => ({
  ...(await vi.importActual<object>("@/server/cache")),
  commitAndRevalidate: (tags: string[], work: () => Promise<unknown>) => commitSpy(tags, work),
}));

const { unpublishExperience } = await import("../server/service");

describe("experience public writes", () => {
  beforeEach(() => {
    revalidateSpy.mockReset();
    commitSpy.mockClear();
  });

  it("[EXP-068] a public-affecting write revalidates the experience tags and every detail page", async () => {
    await expect(unpublishExperience("00000000-0000-4000-8000-000000000001", 3)).resolves.toBe(
      "done",
    );
    expect(commitSpy.mock.calls[0]![0]).toEqual(["experience", "profile"]);
    // A slug published after the build is cached behind the fallback shell and does not follow the tag.
    expect(revalidateSpy).toHaveBeenCalledWith("/experience/[slug]", "page");
    expect(revalidateSpy.mock.invocationCallOrder[0]).toBeGreaterThan(
      commitSpy.mock.invocationCallOrder[0]!,
    );
  });
});
