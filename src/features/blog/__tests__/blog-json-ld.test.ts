import { describe, expect, it } from "vitest";
import { blogJsonLd, blogPostingJsonLd } from "../server/json-ld";
import type { PublicPostEntry } from "../schemas/post";

const site = { url: "https://alex.dev", name: "Alex Rivera" };
const person = { name: "Alex Rivera", url: "https://alex.dev" };

const post: PublicPostEntry & { metaDescription: string; ogImage: string | null } = {
  slug: "design-system",
  title: "Building a design system",
  excerpt: "Tokens, variants and small decisions.",
  publishedAt: "2026-11-12T09:00:00.000Z",
  updatedAt: "2026-11-13T10:00:00.000Z",
  readingMinutes: 6,
  wordCount: 1100,
  tags: ["Design Systems", "Next.js"],
  cover: {
    url: "https://media.test/c-w1600.webp",
    variants: [{ url: "https://media.test/c-w480.webp", width: 480, height: 320 }],
  },
  pinned: true,
  showOnHomepage: true,
  metaDescription: "",
  ogImage: null,
};

describe("blog JSON-LD", () => {
  it("[BLG-076] a post page is one BlogPosting with the post, the profile Person and the site", () => {
    expect(blogPostingJsonLd(post, person, site)).toEqual({
      "@context": "https://schema.org",
      "@type": "BlogPosting",
      headline: "Building a design system",
      description: "Tokens, variants and small decisions.",
      url: "https://alex.dev/blog/design-system",
      mainEntityOfPage: "https://alex.dev/blog/design-system",
      image: "https://media.test/c-w1600.webp",
      datePublished: "2026-11-12T09:00:00.000Z",
      dateModified: "2026-11-13T10:00:00.000Z",
      wordCount: 1100,
      keywords: "Design Systems, Next.js",
      author: { "@type": "Person", name: "Alex Rivera", url: "https://alex.dev" },
      publisher: { "@type": "Organization", name: "Alex Rivera", url: "https://alex.dev" },
    });
  });

  it("[BLG-076] the meta description wins, the OG image stands in for a missing cover, empty values are left out", () => {
    const bare = {
      ...post,
      cover: null,
      tags: [],
      metaDescription: "Meta text",
      ogImage: "https://media.test/og.png",
    };
    const ld = blogPostingJsonLd(bare, null, site);
    expect(ld.description).toBe("Meta text");
    expect(ld.image).toBe("https://media.test/og.png");
    expect(ld).not.toHaveProperty("keywords");
    expect(ld).not.toHaveProperty("author");
    expect(blogPostingJsonLd({ ...bare, ogImage: null }, null, site)).not.toHaveProperty("image");
  });

  it("[BLG-076] /blog is one Blog with BlogPosting references to the posts of page 1", () => {
    const second = { ...post, slug: "second", title: "Second" };
    expect(blogJsonLd([post, second], site, "Blog")).toEqual({
      "@context": "https://schema.org",
      "@type": "Blog",
      name: "Blog",
      url: "https://alex.dev/blog",
      blogPost: [
        {
          "@type": "BlogPosting",
          headline: "Building a design system",
          url: "https://alex.dev/blog/design-system",
          datePublished: "2026-11-12T09:00:00.000Z",
        },
        {
          "@type": "BlogPosting",
          headline: "Second",
          url: "https://alex.dev/blog/second",
          datePublished: "2026-11-12T09:00:00.000Z",
        },
      ],
    });
  });
});
