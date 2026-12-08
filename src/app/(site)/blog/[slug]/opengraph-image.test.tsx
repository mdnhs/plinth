import { beforeEach, describe, expect, it, vi } from "vitest";

const getBlogPostView = vi.fn();
const fetchShareImage = vi.fn();
const defaultOgImage = vi.fn();

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {} }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NEXT_NOT_FOUND");
  },
}));
vi.mock("@/features/blog", async () => ({
  getBlogPostView: (slug: string) => getBlogPostView(slug),
  getBlogPostSlugs: async () => [],
  blogShareCard: (title: string) => ({ title, description: "alex.dev/blog" }),
  // The real slug rule (only the presentational pieces of the barrel are faked).
  postSlugSchema: (
    await vi.importActual<typeof import("@/features/blog")>("@/features/blog/schemas/post")
  ).postSlugSchema,
}));
vi.mock("@/features/seo", () => ({
  defaultOgImage: (deps: unknown) => defaultOgImage(deps),
  ogImageContentType: "image/png",
  ogImageSize: { width: 1200, height: 630 },
}));
vi.mock("@/features/site-settings", () => ({
  getSiteSettings: async () => ({ title: "Site", accent: "violet" }),
}));
vi.mock("@/server/env", () => ({ getEnv: () => ({ NEXT_PUBLIC_SITE_URL: "https://alex.dev" }) }));
vi.mock("@/server/share-image", () => ({
  fetchShareImage: (url: string) => fetchShareImage(url),
}));

const { default: Image } = await import("./opengraph-image");
const params = (slug: string) => ({ params: Promise.resolve({ slug }) });

describe("blog post share image route", () => {
  beforeEach(() => {
    getBlogPostView.mockReset();
    fetchShareImage.mockReset();
    defaultOgImage.mockReset();
    defaultOgImage.mockImplementation(async () => new Response("generated"));
  });

  it("[BLG-075] a segment that can never be a slug is a 404 before any cached read", async () => {
    for (const junk of ["Hello", "wp-login.php", "a--b", "x".repeat(81), "opengraph-image"])
      await expect(Image(params(junk))).rejects.toThrow("NEXT_NOT_FOUND");
    expect(getBlogPostView).not.toHaveBeenCalled();
  });

  it("[BLG-075] a hidden post is a 404; a public one without an upload gets the generated card", async () => {
    getBlogPostView.mockResolvedValueOnce({ kind: "missing" });
    await expect(Image(params("draft-post"))).rejects.toThrow("NEXT_NOT_FOUND");
    getBlogPostView.mockResolvedValueOnce({
      kind: "post",
      post: { title: "Tokens", ogImage: null },
    });
    await Image(params("tokens"));
    const { getSettings } = defaultOgImage.mock.calls[0]![0] as {
      getSettings: () => Promise<unknown>;
    };
    expect(await getSettings()).toEqual({
      title: "Tokens",
      description: "alex.dev/blog",
      accent: "violet",
    });
  });

  it("[BLG-075] serves the uploaded share image's bytes", async () => {
    getBlogPostView.mockResolvedValue({
      kind: "post",
      post: { title: "Tokens", ogImage: "https://media.example/og.webp" },
    });
    fetchShareImage.mockResolvedValue({ type: "image/webp", body: new Uint8Array([1, 2]) });
    const res = (await Image(params("tokens"))) as Response;
    expect(res.headers.get("content-type")).toBe("image/webp");
    expect(defaultOgImage).not.toHaveBeenCalled();
  });
});
