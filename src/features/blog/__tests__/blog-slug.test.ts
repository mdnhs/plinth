import { describe, expect, it } from "vitest";
import { generateSlug } from "../server/slug";

const none = new Set<string>();

describe("blog slug generator", () => {
  it("[BLG-010] every word of the title is kept, lowercase ASCII with single hyphens", () => {
    expect(generateSlug("Zustand vs Redux for a booking flow", none)).toBe(
      "zustand-vs-redux-for-a-booking-flow",
    );
    expect(generateSlug("Cutting initial page load by 30% in a Next.js app", none)).toBe(
      "cutting-initial-page-load-by-30-in-a-next-js-app",
    );
  });

  it("[BLG-010] accents are folded and other characters dropped", () => {
    expect(generateSlug("Café crème — à la carte!", none)).toBe("cafe-creme-a-la-carte");
  });

  it("[BLG-010] a title with no ASCII letter or digit falls back to post", () => {
    expect(generateSlug("ডিজাইন সিস্টেম", none)).toBe("post");
    expect(generateSlug("", none)).toBe("post");
    expect(generateSlug("設計システム", new Set(["post"]))).toBe("post-2");
  });

  it("[BLG-010] collisions with live, draft and old slugs get -2, -3 and stay within 80 characters", () => {
    expect(generateSlug("Hello", new Set(["hello"]))).toBe("hello-2");
    expect(generateSlug("Hello", new Set(["hello", "hello-2"]))).toBe("hello-3");
    const long = "word ".repeat(30);
    const base = generateSlug(long, none);
    expect(base.length).toBeLessThanOrEqual(80);
    const next = generateSlug(long, new Set([base]));
    expect(next.length).toBeLessThanOrEqual(80);
    expect(next.endsWith("-2")).toBe(true);
  });

  it("[BLG-010] the reserved share image name is never generated", () => {
    expect(generateSlug("Opengraph image", none)).toBe("post-opengraph-image");
  });
});
