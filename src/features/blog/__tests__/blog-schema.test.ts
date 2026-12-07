import { describe, expect, it } from "vitest";
import { RICH_TEXT_MAX_CHARS, richTextDocSchema } from "@/shared/lib/rich-text/schema";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import {
  BLOG_LIMITS,
  blockingIssues,
  emptyPostSnapshot,
  postDraftSchema,
  postSlugSchema,
  publishChecks,
  type PostDraftInput,
} from "../schemas/post";

const doc = (text: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

const draft = (overrides: Partial<PostDraftInput> = {}) => ({
  ...emptyPostSnapshot("hello"),
  title: "Hello",
  excerpt: "A short excerpt.",
  body: doc("Some words here."),
  ...overrides,
});

const issuePaths = (value: unknown) => {
  const result = postDraftSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
};

describe("blog post schema", () => {
  it("[BLG-009] a draft may have an empty title, excerpt and body", () => {
    expect(issuePaths(draft({ title: "", excerpt: "", body: emptyPostSnapshot().body }))).toEqual(
      [],
    );
  });

  it("[BLG-009] the title limit counts code points: 120 Bengali characters pass, 121 do not", () => {
    const bengali = "ক".repeat(120);
    // Each Bengali letter is one code point (one UTF-16 unit); an emoji is one code point but two units.
    expect(issuePaths(draft({ title: bengali }))).toEqual([]);
    expect(issuePaths(draft({ title: `${bengali}ক` }))).toEqual(["title"]);
    expect(issuePaths(draft({ title: "😀".repeat(120) }))).toEqual([]);
    expect(issuePaths(draft({ title: "😀".repeat(121) }))).toEqual(["title"]);
  });

  it("[BLG-009] excerpt 160, cover alt 200, meta title 60 and meta description 160 code points", () => {
    const at = (n: number) => "é".repeat(n);
    expect(
      issuePaths(
        draft({
          excerpt: at(BLOG_LIMITS.excerpt),
          coverAlt: at(BLOG_LIMITS.coverAlt),
          metaTitle: at(BLOG_LIMITS.metaTitle),
          metaDescription: at(BLOG_LIMITS.metaDescription),
        }),
      ),
    ).toEqual([]);
    expect(
      issuePaths(
        draft({
          excerpt: at(161),
          coverAlt: at(201),
          metaTitle: at(61),
          metaDescription: at(161),
        }),
      ).sort(),
    ).toEqual(["coverAlt", "excerpt", "metaDescription", "metaTitle"]);
  });

  it("[BLG-009] at most 5 tags of 1..30 code points, trimmed and stored as typed", () => {
    const parsed = postDraftSchema.parse(draft({ tags: ["  Next.js ", "AI & Agents"] }));
    expect(parsed.tags).toEqual(["Next.js", "AI & Agents"]);
    expect(issuePaths(draft({ tags: ["a", "b", "c", "d", "e", "f"] }))).toEqual(["tags"]);
    expect(issuePaths(draft({ tags: ["   "] }))).toEqual(["tags.0"]);
    expect(issuePaths(draft({ tags: ["ট".repeat(30)] }))).toEqual([]);
    expect(issuePaths(draft({ tags: ["ট".repeat(31)] }))).toEqual(["tags.0"]);
  });

  it("[BLG-009] tags are unique by their NFC lower-case key", () => {
    expect(issuePaths(draft({ tags: ["React", "react"] }))).toEqual(["tags.1"]);
    // "Café" precomposed (NFC) and decomposed (NFD) are the same tag.
    expect(issuePaths(draft({ tags: ["Café", "CAFÉ"] }))).toEqual(["tags.1"]);
    expect(issuePaths(draft({ tags: ["Cafe", "Café"] }))).toEqual([]);
  });

  it("[BLG-009] the body allows 50,000 characters of text (more than other rich text) and refuses more", () => {
    const long = doc("a".repeat(BLOG_LIMITS.bodyChars));
    expect(richTextDocSchema.safeParse(doc("a".repeat(RICH_TEXT_MAX_CHARS + 1))).success).toBe(
      false,
    );
    expect(issuePaths(draft({ body: long }))).toEqual([]);
    expect(issuePaths(draft({ body: doc("a".repeat(BLOG_LIMITS.bodyChars + 1)) }))).toEqual([
      "body",
    ]);
  });

  it("[BLG-009] body images must be processed upload keys", () => {
    const image = (src: string): RichTextDoc => ({
      type: "doc",
      content: [
        { type: "image", attrs: { src, alt: "x", width: 10, height: 10, decorative: false } },
      ],
    });
    expect(
      issuePaths(
        draft({ body: image("uploads/2026/00000000-0000-4000-8000-000000000001-w1600.webp") }),
      ),
    ).toEqual([]);
    expect(
      issuePaths(draft({ body: image("uploads/2026/00000000-0000-4000-8000-000000000001.png") })),
    ).toEqual(["body"]);
  });

  it("[BLG-009] unknown fields and a non-ISO publish date are refused with field paths", () => {
    expect(issuePaths({ ...draft(), extra: 1 })).toEqual([""]);
    expect(issuePaths(draft({ publishDate: "tomorrow" }))).toEqual(["publishDate"]);
    expect(issuePaths(draft({ publishDate: "2026-12-12T09:00:00Z" }))).toEqual([]);
  });

  it("[BLG-009] title, excerpt and a body with words block publishing; 300 words and the cover are advisory", () => {
    const checks = publishChecks({ title: "", excerpt: "", coverKey: null }, 10);
    expect(checks.map((c) => [c.label, c.met, c.blocking])).toEqual([
      ["Title", false, true],
      ["At least 300 words", false, false],
      ["Excerpt", false, true],
      ["Cover image (optional)", false, false],
    ]);
    expect(
      blockingIssues({ title: "", excerpt: "", coverKey: null }, 0).map((i) => i.path),
    ).toEqual([["title"], ["excerpt"], ["body"]]);
    // Short body, no cover: advisory only, nothing blocks.
    expect(blockingIssues({ title: "T", excerpt: "E", coverKey: null }, 12)).toEqual([]);
    expect(
      publishChecks({ title: "T", excerpt: "E", coverKey: "k" }, 300).every((c) => c.met),
    ).toBe(true);
  });

  it("[BLG-010] an edited slug is lowercase ASCII words with single hyphens, 1..80, not reserved", () => {
    expect(postSlugSchema.safeParse("zustand-vs-redux-booking-flow").success).toBe(true);
    for (const bad of [
      "",
      "Upper",
      "two--hyphens",
      "-lead",
      "trail-",
      "café",
      "a b",
      "opengraph-image",
    ]) {
      expect(postSlugSchema.safeParse(bad).success, bad).toBe(false);
    }
    expect(postSlugSchema.safeParse("a".repeat(80)).success).toBe(true);
    expect(postSlugSchema.safeParse("a".repeat(81)).success).toBe(false);
  });
});
