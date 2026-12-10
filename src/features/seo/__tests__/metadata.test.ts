import { describe, expect, it } from "vitest";
import { buildMetadata, buildRootMetadata, canonicalUrl } from "../server/metadata";

const site = { title: "Alex Rivera", description: "Product engineer." };
const deps = { getSettings: async () => site, siteUrl: "https://alex.example" };

describe("buildMetadata", () => {
  it("[SEO-001] page title uses the template `%s | <site title>`, with OG and Twitter fields", async () => {
    const meta = await buildMetadata(
      { title: "Projects", description: "Things I built.", path: "/projects" },
      deps,
    );
    expect(meta.title).toEqual({
      absolute: "Projects | Alex Rivera",
      template: "%s | Alex Rivera",
    });
    expect(meta.description).toBe("Things I built.");
    expect(meta.alternates?.canonical).toBe("https://alex.example/projects");
    expect(meta.openGraph).toMatchObject({
      type: "website",
      url: "https://alex.example/projects",
      siteName: "Alex Rivera",
      title: "Projects | Alex Rivera",
      description: "Things I built.",
    });
    expect(meta.twitter).toMatchObject({
      card: "summary_large_image",
      title: "Projects | Alex Rivera",
      description: "Things I built.",
    });
  });

  it("[SEO-001] without a title the page title is the site title; description falls back to the site's", async () => {
    const meta = await buildMetadata({ path: "/" }, deps);
    expect(meta.title).toEqual({ absolute: "Alex Rivera", template: "%s | Alex Rivera" });
    expect(meta.description).toBe("Product engineer.");
    expect(meta.openGraph).toMatchObject({ description: "Product engineer." });
  });

  it("[SEO-001] an empty site description is omitted rather than rendered empty", async () => {
    const meta = await buildMetadata(
      { path: "/" },
      { ...deps, getSettings: async () => ({ title: "Alex", description: "" }) },
    );
    expect(meta.description).toBeUndefined();
  });

  it("[SEO-001] an explicit image and article type go to Open Graph and Twitter; no image keeps the default OG file", async () => {
    const meta = await buildMetadata(
      { title: "Post", path: "/blog/post", image: "/blog/post/og.png", type: "article" },
      deps,
    );
    expect(meta.openGraph).toMatchObject({
      type: "article",
      images: [{ url: "/blog/post/og.png" }],
    });
    expect(meta.twitter).toMatchObject({ images: ["/blog/post/og.png"] });

    const plain = await buildMetadata({ path: "/" }, deps);
    expect(plain.openGraph).not.toHaveProperty("images");
    expect(plain.twitter).not.toHaveProperty("images");
  });

  it("[SEO-002] metadataBase is NEXT_PUBLIC_SITE_URL", async () => {
    const meta = await buildMetadata({ path: "/" }, deps);
    expect(meta.metadataBase?.toString()).toBe("https://alex.example/");
    const root = await buildRootMetadata({ ...deps, getAvatarUrl: async () => null });
    expect(root.metadataBase?.toString()).toBe("https://alex.example/");
    expect(root.icons).toBeUndefined();
    const withAvatar = await buildRootMetadata({
      ...deps,
      getAvatarUrl: async () => "https://cdn.example/me.webp",
    });
    expect(withAvatar.icons).toEqual({
      icon: "https://cdn.example/me.webp",
      apple: "https://cdn.example/me.webp",
    });
    expect(root.title).toEqual({ default: "Alex Rivera", template: "%s | Alex Rivera" });
    expect(root.description).toBe("Product engineer.");
  });
});

describe("canonicalUrl", () => {
  const base = "https://alex.example";

  it("[SEO-002] canonical URLs are absolute with no trailing slash duplicate, query or fragment", () => {
    expect(canonicalUrl("/", base)).toBe("https://alex.example");
    expect(canonicalUrl("", base)).toBe("https://alex.example");
    expect(canonicalUrl("/projects/", base)).toBe("https://alex.example/projects");
    expect(canonicalUrl("/projects", base)).toBe("https://alex.example/projects");
    expect(canonicalUrl("/projects//x///", base)).toBe("https://alex.example/projects/x");
    expect(canonicalUrl("/blog?page=2#top", base)).toBe("https://alex.example/blog");
    expect(canonicalUrl("/a/../b", base)).toBe("https://alex.example/b");
  });

  it("[SEO-002] keeps a base path and never leaves the site origin", () => {
    expect(canonicalUrl("/about", "https://alex.example/site")).toBe(
      "https://alex.example/site/about",
    );
    expect(() => canonicalUrl("//evil.example/x", base)).toThrow();
    expect(() => canonicalUrl("https://evil.example/x", base)).toThrow();
    expect(() => canonicalUrl("about", base)).toThrow();
  });
});
