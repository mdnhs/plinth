import { describe, expect, it } from "vitest";
import { blogShareCard } from "../server/og";

describe("blog share card", () => {
  it("[BLG-075] the generated card shows the post title and <site host>/blog", () => {
    expect(blogShareCard("Building a design system", "https://alex.dev")).toEqual({
      title: "Building a design system",
      description: "alex.dev/blog",
    });
    expect(blogShareCard("T", "http://localhost:3230/")).toEqual({
      title: "T",
      description: "localhost:3230/blog",
    });
  });
});
