import { describe, expect, it } from "vitest";
import { projectJsonLd } from "../lib/json-ld";

const project = {
  name: "Skyvoya",
  summary: "A booking app.",
  metaDescription: "",
  cover: { url: "https://media.example/cover-w1600.webp", variants: [] },
  year: 2025,
  stack: ["Next.js", "Postgres"],
};
const input = {
  url: "https://site.example/projects/skyvoya",
  author: { name: "Ada Lovelace", url: "https://site.example" },
};

describe("project JSON-LD", () => {
  it("[PRJ-076] one CreativeWork with name, description, url, cover image, year, stack keywords and the profile Person", () => {
    expect(projectJsonLd(project, input)).toEqual({
      "@context": "https://schema.org",
      "@type": "CreativeWork",
      name: "Skyvoya",
      description: "A booking app.",
      url: "https://site.example/projects/skyvoya",
      image: "https://media.example/cover-w1600.webp",
      dateCreated: "2025",
      keywords: "Next.js, Postgres",
      author: { "@type": "Person", name: "Ada Lovelace", url: "https://site.example" },
    });
  });

  it("[PRJ-076] the meta description wins over the summary; no cover, stack or profile leaves those fields out", () => {
    const data = projectJsonLd(
      { ...project, metaDescription: "Custom.", cover: null, stack: [] },
      { ...input, author: null },
    );
    expect(data.description).toBe("Custom.");
    expect(data).not.toHaveProperty("image");
    expect(data).not.toHaveProperty("keywords");
    expect(data).not.toHaveProperty("author");
  });
});
