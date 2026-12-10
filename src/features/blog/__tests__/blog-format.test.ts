import { describe, expect, it } from "vitest";
import {
  adminMeta,
  countWords,
  formatPostDate,
  formatPostTime,
  paginate,
  publicMeta,
  readingLabel,
  readingMinutes,
  tagSlug,
  wordCountLocale,
} from "../lib/format";

describe("blog format", () => {
  it("[BLG-011] words of English text, punctuation not counted", () => {
    expect(countWords("Tokens, variants, and the small decisions — that keep it.")).toBe(9);
    expect(countWords("")).toBe(0);
  });

  it("[BLG-011] Bengali words count", () => {
    expect(countWords("আমি বাংলায় লিখি।")).toBe(3);
  });

  it("[BLG-011] CJK text counts by word segment, not as one word", () => {
    expect(countWords("我喜欢写代码")).toBeGreaterThan(1);
    expect(countWords("日本語の文章を書きます")).toBeGreaterThan(1);
  });

  it("[BLG-011] words are counted with the fixed en locale, whatever the host's default", () => {
    expect(wordCountLocale()).toBe("en");
    const text = "Tokens, variants — আমি বাংলায় লিখি। 我喜欢写代码";
    const reference = [...new Intl.Segmenter("en", { granularity: "word" }).segment(text)].filter(
      (s) => s.isWordLike,
    ).length;
    expect(countWords(text)).toBe(reference);
  });

  it("[BLG-011] reading time is 200 words a minute, rounded up, at least 1", () => {
    expect([0, 1, 200, 201, 1000, 1001, 1200].map(readingMinutes)).toEqual([1, 1, 1, 2, 5, 6, 6]);
    expect(readingLabel(6)).toBe("6 min read");
  });

  it("[BLG-011] public dates use a 2-digit day in the site time zone", () => {
    expect(formatPostDate("2026-11-12T12:00:00Z", "UTC")).toBe("Nov 12, 2026");
    expect(formatPostDate(new Date("2026-07-09T12:00:00Z"), "UTC")).toBe("Jul 09, 2026");
    // 23:30 UTC is already the next day in Dhaka.
    expect(formatPostDate("2026-07-09T23:30:00Z", "Asia/Dhaka")).toBe("Jul 10, 2026");
    expect(formatPostTime("2026-12-12T09:00:00Z", "UTC")).toBe("09:00");
  });

  it("[BLG-011] the public meta has two spaces around the dot, the admin meta one", () => {
    const post = { publishedAt: "2026-11-12T12:00:00Z", readingMinutes: 6 };
    expect(publicMeta(post, "UTC")).toBe("Nov 12, 2026  ·  6 min read");
    expect(publicMeta(post, "UTC", "Design Systems")).toBe(
      "Nov 12, 2026  ·  6 min read  ·  Design Systems",
    );
    expect(adminMeta(post, "UTC")).toBe("Nov 12, 2026 · 6 min read");
  });

  it("[BLG-065] a tag slug follows the category slug rule: ASCII slug, else a stable hash", () => {
    expect(tagSlug("Performance")).toBe("performance");
    expect(tagSlug(" Design Systems ")).toBe("design-systems");
    expect(tagSlug("DESIGN SYSTEMS")).toBe("design-systems");
    expect(tagSlug("AI & Agents")).toMatch(/^ai-agents-[0-9a-z]+$/);
    expect(tagSlug("AI & Agents")).toBe(tagSlug("ai & agents"));
    expect(tagSlug("ডিজাইন")).toMatch(/^t-[0-9a-z]+$/);
    expect(tagSlug("Next.js")).not.toBe(tagSlug("Next js"));
  });

  it("[BLG-065] pagination: 6 per page, an out-of-range page shows the last, page 1 below the range", () => {
    const list = Array.from({ length: 13 }, (_, i) => i);
    expect(paginate(list, 1, 6)).toEqual({ items: [0, 1, 2, 3, 4, 5], page: 1, pageCount: 3 });
    expect(paginate(list, 3, 6)).toEqual({ items: [12], page: 3, pageCount: 3 });
    expect(paginate(list, 9, 6).page).toBe(3);
    expect(paginate(list, 0, 6).page).toBe(1);
    expect(paginate(list, Number.NaN, 6).page).toBe(1);
    expect(paginate([], 1, 6)).toEqual({ items: [], page: 1, pageCount: 1 });
  });
});
