import { beforeEach, describe, expect, it, vi } from "vitest";

const getProjectDetail = vi.fn();
const fetchShareImage = vi.fn();
const defaultOgImage = vi.fn();
const cacheLife = vi.fn();
const connection = vi.fn(async () => {});

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: (p: unknown) => cacheLife(p) }));
vi.mock("next/server", () => ({ connection: () => connection() }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/projects", () => ({
  getProjectDetail: (slug: string) => getProjectDetail(slug),
  getProjectDetailSlugs: async () => [],
}));
vi.mock("@/features/seo", () => ({
  defaultOgImage: (deps: unknown) => defaultOgImage(deps),
  ogImageContentType: "image/png",
  ogImageSize: { width: 1200, height: 630 },
}));
vi.mock("@/features/site-settings", () => ({
  getSiteSettings: async () => ({ title: "Site", accent: "violet" }),
}));
vi.mock("@/server/share-image", () => ({
  fetchShareImage: (url: string) => fetchShareImage(url),
}));

const { default: Image } = await import("./opengraph-image");

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const project = (ogImageUrl: string | null) => ({
  kind: "project",
  project: { name: "Skyvoya", category: "Web apps", year: 2025, ogImageUrl },
  next: null,
});

describe("project detail share image route", () => {
  beforeEach(() => {
    getProjectDetail.mockReset();
    fetchShareImage.mockReset();
    cacheLife.mockReset();
    defaultOgImage.mockReset();
    defaultOgImage.mockImplementation(async () => new Response("generated"));
  });

  it("[PRJ-075] serves the uploaded share image's bytes and type", async () => {
    getProjectDetail.mockResolvedValue(project("https://media.example/og.webp"));
    fetchShareImage.mockResolvedValue({ type: "image/webp", body: new Uint8Array([7, 8, 9]) });
    const res = (await Image(params("skyvoya"))) as Response;
    expect(fetchShareImage).toHaveBeenCalledWith("https://media.example/og.webp");
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([7, 8, 9]));
    expect(defaultOgImage).not.toHaveBeenCalled();
  });

  it("[PRJ-075] generates the card with the name, category · year and accent without an upload (or when it cannot be read)", async () => {
    for (const [url, uploaded] of [
      [null, null],
      ["https://media.example/og.webp", null],
    ] as const) {
      defaultOgImage.mockClear();
      getProjectDetail.mockResolvedValue(project(url));
      fetchShareImage.mockResolvedValue(uploaded);
      expect(await ((await Image(params("skyvoya"))) as Response).text()).toBe("generated");
      const deps = defaultOgImage.mock.calls[0]![0] as { getSettings: () => Promise<unknown> };
      expect(await deps.getSettings()).toEqual({
        title: "Skyvoya",
        description: "Web apps · 2025",
        accent: "violet",
      });
    }
  });

  it("[PRJ-075] a failed read of the uploaded image is cached for minutes only, a good one for days", async () => {
    getProjectDetail.mockResolvedValue(project("https://media.example/og.webp"));
    fetchShareImage.mockResolvedValue(null);
    await Image(params("skyvoya"));
    // A slow or failing R2 once must not pin the generated card for days.
    expect(cacheLife).toHaveBeenLastCalledWith("minutes");
    fetchShareImage.mockResolvedValue({ type: "image/webp", body: new Uint8Array([1]) });
    await Image(params("skyvoya"));
    expect(cacheLife).toHaveBeenLastCalledWith("days");
  });

  it("[PRJ-075] renders per request, so no cached route answer (an old card or a 404) outlives a publish", async () => {
    getProjectDetail.mockResolvedValue(project(null));
    connection.mockClear();
    await Image(params("skyvoya"));
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("[PRJ-069] an unknown, draft or case-study-off slug gets no image (404), as the page", async () => {
    for (const view of [{ kind: "missing" }, { kind: "redirect", to: "skyvoya" }]) {
      getProjectDetail.mockResolvedValue(view);
      await expect(Image(params("gone"))).rejects.toThrow("NEXT_NOT_FOUND");
    }
    expect(defaultOgImage).not.toHaveBeenCalled();
    expect(fetchShareImage).not.toHaveBeenCalled();
  });
});
