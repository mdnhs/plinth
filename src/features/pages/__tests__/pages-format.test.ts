import { describe, expect, it } from "vitest";
import {
  copyrightLine,
  effectiveDescription,
  effectiveTitle,
  lastUpdatedLabel,
  seoStatus,
  wordmarkLines,
} from "../lib/format";

describe("pages format", () => {
  it("[PGS-009] the wordmark splits the full name at the first space", () => {
    expect(wordmarkLines(null, "Alex Rivera", "Site")).toEqual(["Alex", "Rivera"]);
  });

  it("[PGS-009] a one-word name is one line", () => {
    expect(wordmarkLines(null, "Cher", "Site")).toEqual(["Cher"]);
  });

  it("[PGS-009] a three-word name keeps the rest on the second line", () => {
    expect(wordmarkLines("", "María José García", "Site")).toEqual(["María", "José García"]);
  });

  it("[PGS-009] a Bengali name splits at its first space", () => {
    expect(wordmarkLines(null, "নাজমুল হাসান", "Site")).toEqual(["নাজমুল", "হাসান"]);
  });

  it("[PGS-009] an override with a line break is used as its two lines", () => {
    expect(wordmarkLines("Alex R.\nStudio", "Alex Rivera", "Site")).toEqual(["Alex R.", "Studio"]);
    expect(wordmarkLines(" Alexander ", "Alex Rivera", "Site")).toEqual(["Alexander"]);
  });

  it("[PGS-009] without an override or a name the site title is used the same way", () => {
    expect(wordmarkLines(null, null, "Plinth Studio")).toEqual(["Plinth", "Studio"]);
    expect(wordmarkLines("  ", "  ", "")).toEqual([]);
  });

  it("[PGS-009] the copyright reads © year holder with one full stop", () => {
    expect(copyrightLine("Alex Rivera", 2026)).toBe("© 2026 Alex Rivera.");
  });

  it("[PGS-009] a holder ending with a full stop gets no second one", () => {
    expect(copyrightLine("Rivera Ltd.", 2026)).toBe("© 2026 Rivera Ltd.");
    expect(copyrightLine("", 2026)).toBe("© 2026");
  });

  it("[PGS-009] the last-updated label is the UTC date, also near midnight", () => {
    expect(lastUpdatedLabel(new Date("2026-11-24T12:00:00Z"))).toBe("Last updated · Nov 24, 2026");
    // 23:59 UTC is still the 24th in UTC, whatever the server's own zone; 00:30 UTC is the 25th.
    expect(lastUpdatedLabel("2026-11-24T23:59:59.000Z")).toBe("Last updated · Nov 24, 2026");
    expect(lastUpdatedLabel("2026-11-25T00:30:00.000Z")).toBe("Last updated · Nov 25, 2026");
  });

  it("[PGS-009] the SEO status follows the SEO-026 order: hidden, no description, title too long, good", () => {
    const page = {
      title: "About",
      intro: "Intro",
      metaTitle: null,
      metaDescription: null,
      indexed: true,
      public: true,
    };
    expect(seoStatus(page)).toBe("good");
    expect(seoStatus({ ...page, indexed: false })).toBe("hidden");
    expect(seoStatus({ ...page, public: false })).toBe("hidden");
    expect(seoStatus({ ...page, intro: "" })).toBe("no_description");
    expect(seoStatus({ ...page, intro: "", metaDescription: "Desc" })).toBe("good");
    expect(seoStatus({ ...page, metaTitle: "a".repeat(61) })).toBe("title_too_long");
    expect(seoStatus({ ...page, title: "a".repeat(61) })).toBe("title_too_long");
    expect(seoStatus({ ...page, title: "a".repeat(61), metaTitle: "Short" })).toBe("good");
    expect(seoStatus({ ...page, intro: "", metaTitle: "a".repeat(61) })).toBe("no_description");
    expect(effectiveTitle({ title: "About", metaTitle: " " })).toBe("About");
    expect(effectiveDescription({ intro: " Intro ", metaDescription: null })).toBe("Intro");
  });

  it("[PGS-009] the title length counts code points: 60 Bengali letters or 31 emoji are not too long", () => {
    const page = {
      intro: "Intro",
      metaTitle: null,
      metaDescription: null,
      indexed: true,
      public: true,
    };
    expect(seoStatus({ ...page, title: "ক".repeat(60) })).toBe("good");
    expect(seoStatus({ ...page, title: "😀".repeat(31) })).toBe("good");
    expect(seoStatus({ ...page, title: "😀".repeat(61) })).toBe("title_too_long");
  });
});
