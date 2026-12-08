import { describe, expect, it } from "vitest";
import { contactSettingsPatchSchema } from "../schemas/contact-settings";

function refusedAt(value: unknown): string[] {
  const result = contactSettingsPatchSchema.safeParse(value);
  return result.success ? [] : result.error.issues.map((issue) => issue.path.join("."));
}

const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

describe("contactSettingsPatchSchema", () => {
  it("[MSG-008] accepts a partial patch of one card's fields and refuses an empty or unknown one", () => {
    expect(contactSettingsPatchSchema.parse({ formEnabled: false })).toEqual({
      formEnabled: false,
    });
    // Refused as a whole (the email stays in Settings > General, the version travels beside the patch).
    for (const bad of [{}, { contactEmail: "a@example.com" }, { version: 1 }]) {
      expect(new Set(refusedAt(bad)), JSON.stringify(bad)).toEqual(new Set([""]));
    }
  });

  it("[MSG-008] the reply-time and Book a call labels are trimmed one-liners of 60 and 40", () => {
    expect(contactSettingsPatchSchema.parse({ replyTimeLabel: "  Usually replies  " })).toEqual({
      replyTimeLabel: "Usually replies",
    });
    expect(refusedAt({ replyTimeLabel: "x".repeat(60) })).toEqual([]);
    expect(refusedAt({ replyTimeLabel: "x".repeat(61) })).toEqual(["replyTimeLabel"]);
    expect(refusedAt({ bookCallLabel: "x".repeat(40) })).toEqual([]);
    expect(refusedAt({ bookCallLabel: "x".repeat(41) })).toEqual(["bookCallLabel"]);
    expect(refusedAt({ bookCallLabel: "Book\na call" })).toEqual(["bookCallLabel"]);
  });

  it("[MSG-008] the Book a call URL is an absolute https: URL up to 500 characters, or null", () => {
    expect(refusedAt({ bookCallUrl: "https://cal.example.test/alex/15min" })).toEqual([]);
    expect(refusedAt({ bookCallUrl: null })).toEqual([]);
    expect(contactSettingsPatchSchema.parse({ bookCallUrl: "" })).toEqual({ bookCallUrl: null });
    for (const bad of [
      "http://cal.example.test/x",
      "javascript:alert(1)",
      "/relative",
      "cal.example.test",
      `https://cal.example.test/${"x".repeat(480)}`,
    ]) {
      expect(refusedAt({ bookCallUrl: bad }), bad).toEqual(["bookCallUrl"]);
    }
  });

  it("[MSG-008] the Book a call URL is stored in its normalised form", () => {
    expect(
      contactSettingsPatchSchema.parse({ bookCallUrl: " https://Cal.Example.TEST/alex/15 min " }),
    ).toEqual({ bookCallUrl: "https://cal.example.test/alex/15%20min" });
    expect(contactSettingsPatchSchema.parse({ bookCallUrl: "https://cal.example.test" })).toEqual({
      bookCallUrl: "https://cal.example.test/",
    });
  });

  it("[MSG-008] the 500-character limit applies to the stored (normalised) form, so a stored link saves again", () => {
    // 490 characters typed, but each space becomes %20: the normal form is longer than 500.
    const spaced = `https://cal.example.test/${"a ".repeat(232)}x`;
    expect(spaced.length).toBeLessThanOrEqual(500);
    expect(new URL(spaced).href.length).toBeGreaterThan(500);
    expect(refusedAt({ bookCallUrl: spaced })).toEqual(["bookCallUrl"]);
    // Exactly 500 in its normal form passes, and its stored value parses to itself.
    const exact = `https://cal.example.test/${"x".repeat(500 - "https://cal.example.test/".length)}`;
    const stored = contactSettingsPatchSchema.parse({ bookCallUrl: exact }).bookCallUrl!;
    expect(stored.length).toBe(500);
    expect(contactSettingsPatchSchema.parse({ bookCallUrl: stored }).bookCallUrl).toBe(stored);
  });

  it("[MSG-008] a Book a call URL carrying a user name or password is refused", () => {
    for (const bad of [
      "https://user:secret@cal.example.test/x",
      "https://user@cal.example.test/x",
      "https://:secret@cal.example.test/x",
    ]) {
      expect(refusedAt({ bookCallUrl: bad }), bad).toEqual(["bookCallUrl"]);
    }
  });

  it("[MSG-008] topics are 0..12 unique (case-insensitive) labels of 1..24", () => {
    expect(refusedAt({ topics: [] })).toEqual([]);
    expect(refusedAt({ topics: ["Job", "Freelance", "Just saying hi"] })).toEqual([]);
    expect(refusedAt({ topics: Array.from({ length: 12 }, (_, i) => `T${i}`) })).toEqual([]);
    expect(refusedAt({ topics: Array.from({ length: 13 }, (_, i) => `T${i}`) })).toEqual([
      "topics",
    ]);
    expect(refusedAt({ topics: ["Job", "job"] })).toEqual(["topics.1"]);
    expect(refusedAt({ topics: ["  "] })).toEqual(["topics.0"]);
    expect(refusedAt({ topics: ["x".repeat(25)] })).toEqual(["topics.0"]);
  });

  it("[MSG-008] quick replies are 0..5 texts of 1..300", () => {
    expect(refusedAt({ quickReplies: ["Thanks, will reply soon"] })).toEqual([]);
    expect(refusedAt({ quickReplies: Array.from({ length: 6 }, () => "x") })).toEqual([
      "quickReplies",
    ]);
    expect(refusedAt({ quickReplies: ["x".repeat(301)] })).toEqual(["quickReplies.0"]);
    expect(refusedAt({ quickReplies: [""] })).toEqual(["quickReplies.0"]);
  });

  it("[MSG-008] retention is 30, 90, 180, 365, 730 days or null (keep)", () => {
    for (const days of [30, 90, 180, 365, 730, null]) {
      expect(refusedAt({ retentionDays: days }), String(days)).toEqual([]);
    }
    for (const days of [0, 7, 366, "365"]) {
      expect(refusedAt({ retentionDays: days }), String(days)).toEqual(["retentionDays"]);
    }
  });

  it("[MSG-008] page title 0..80, intro 0..240, meta title 0..60, meta description 0..160", () => {
    expect(refusedAt({ pageTitle: "x".repeat(80), pageIntro: "x".repeat(240) })).toEqual([]);
    expect(refusedAt({ pageTitle: "x".repeat(81) })).toEqual(["pageTitle"]);
    expect(refusedAt({ pageIntro: "x".repeat(241) })).toEqual(["pageIntro"]);
    expect(refusedAt({ pageMetaTitle: "x".repeat(61) })).toEqual(["pageMetaTitle"]);
    expect(refusedAt({ pageMetaDescription: "x".repeat(161) })).toEqual(["pageMetaDescription"]);
    expect(contactSettingsPatchSchema.parse({ pageMetaTitle: "  " })).toEqual({
      pageMetaTitle: null,
    });
  });

  it("[MSG-008] the page body is a rich-text document without images, or null", () => {
    expect(contactSettingsPatchSchema.parse({ pageBody: doc("Good to know") }).pageBody).toEqual(
      doc("Good to know"),
    );
    expect(refusedAt({ pageBody: null })).toEqual([]);
    const withImage = {
      type: "doc",
      content: [
        {
          type: "image",
          attrs: {
            src: "uploads/2026/00000000-0000-4000-8000-000000000001.webp",
            alt: "A photo",
            width: 1,
            height: 1,
            decorative: false,
          },
        },
      ],
    };
    expect(refusedAt({ pageBody: withImage })).toEqual(["pageBody"]);
  });

  it("[MSG-008] the switches are booleans", () => {
    expect(
      refusedAt({
        formEnabled: true,
        spamProtection: false,
        pageVisible: true,
        pageIndexed: false,
      }),
    ).toEqual([]);
    expect(refusedAt({ formEnabled: "yes" })).toEqual(["formEnabled"]);
  });
});
