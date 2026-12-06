import { beforeEach, describe, expect, it, vi } from "vitest";

const getExperienceDetail = vi.fn();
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
vi.mock("@/features/experience", () => ({
  getExperienceDetail: (slug: string) => getExperienceDetail(slug),
  getExperienceDetailSlugs: async () => [],
  formatPeriod: () => "Jan 2024 – Present",
}));
vi.mock("@/features/seo", () => ({
  defaultOgImage: (deps: unknown) => defaultOgImage(deps),
  ogImageContentType: "image/png",
  ogImageSize: { width: 1200, height: 630 },
}));
vi.mock("@/features/site-settings", () => ({
  getSiteSettings: async () => ({ title: "Site", accent: "green" }),
}));
vi.mock("@/server/share-image", () => ({
  fetchShareImage: (url: string) => fetchShareImage(url),
}));

const { default: Image } = await import("./opengraph-image");

const params = (slug: string) => ({ params: Promise.resolve({ slug }) });
const role = (ogImageUrl: string | null) => ({
  kind: "role",
  role: {
    role: "Engineer",
    company: "Kestrel Labs",
    startMonth: "2024-01",
    endMonth: null,
    isCurrent: true,
    ogImageUrl,
  },
});

describe("experience detail share image route", () => {
  beforeEach(() => {
    for (const fn of [getExperienceDetail, fetchShareImage, defaultOgImage, cacheLife])
      fn.mockReset();
    defaultOgImage.mockImplementation(async () => new Response("generated"));
  });

  it("[EXP-075] serves an uploaded image, else the generated card; a failed read is cached for minutes only", async () => {
    getExperienceDetail.mockResolvedValue(role("https://media.example/og.webp"));
    fetchShareImage.mockResolvedValue({ type: "image/webp", body: new Uint8Array([4, 2]) });
    const res = (await Image(params("kestrel-labs"))) as Response;
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(new Uint8Array([4, 2]));
    expect(cacheLife).toHaveBeenLastCalledWith("days");
    fetchShareImage.mockResolvedValue(null);
    expect(await ((await Image(params("kestrel-labs"))) as Response).text()).toBe("generated");
    expect(cacheLife).toHaveBeenLastCalledWith("minutes");
  });

  it("[EXP-075] renders per request, so no cached route answer (an old card or a 404) outlives a publish", async () => {
    getExperienceDetail.mockResolvedValue(role(null));
    connection.mockClear();
    await Image(params("kestrel-labs"));
    expect(connection).toHaveBeenCalledTimes(1);
  });

  it("[EXP-069] an unknown, draft or details-off slug gets no image (404), as the page", async () => {
    for (const view of [{ kind: "missing" }, { kind: "redirect", to: "kestrel-labs" }]) {
      getExperienceDetail.mockResolvedValue(view);
      await expect(Image(params("gone"))).rejects.toThrow("NEXT_NOT_FOUND");
    }
    expect(defaultOgImage).not.toHaveBeenCalled();
  });
});
