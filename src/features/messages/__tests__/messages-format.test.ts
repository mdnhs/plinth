import { describe, expect, it } from "vitest";
import {
  SENDER_TINTS,
  firstLine,
  inboxTime,
  letsTalkSummary,
  receivedLabel,
  senderInitials,
  senderTint,
  socialHandle,
  unreadLabel,
  viaLabel,
} from "../lib/format";

// A frozen clock: Thursday 2026-12-10 12:00 UTC (= 17:00 in Asia/Dhaka, UTC+6).
const NOW = new Date("2026-12-10T12:00:00Z");

describe("message display helpers", () => {
  it("[MSG-009] senderInitials: first and last word, one for one word, whole graphemes", () => {
    expect(senderInitials("Sample sender A")).toBe("SA");
    expect(senderInitials("alex rivera")).toBe("AR");
    expect(senderInitials("  Madonna ")).toBe("M");
    expect(senderInitials("élodie durand")).toBe("ÉD");
    expect(senderInitials("রহিম উদ্দিন")).toBe("রউ");
    expect(senderInitials("কি হল")).toBe("কিহ");
    expect(senderInitials("山田 太郎")).toBe("山太");
    expect(senderInitials("👩‍💻 Dev")).toBe("👩‍💻D");
    expect(senderInitials("")).toBe("");
  });

  it("[MSG-009] senderTint is stable per id and spreads over the four tints", () => {
    const id = "6f9c2a4e-1b2d-4c3e-8f00-123456789abc";
    expect(senderTint(id)).toBe(senderTint(id));
    expect(SENDER_TINTS).toEqual(["brand", "blue", "muted", "warning"]);
    const seen = new Set(
      Array.from({ length: 64 }, (_, i) =>
        senderTint(`00000000-0000-4000-8000-${String(i).padStart(12, "0")}`),
      ),
    );
    expect(seen).toEqual(new Set(SENDER_TINTS));
  });

  it("[MSG-009] firstLine: the first non-empty line, whitespace collapsed, cut at a grapheme with …", () => {
    expect(firstLine("\n\n  A frontend   role\tat your team \nSecond", 60)).toBe(
      "A frontend role at your team",
    );
    expect(firstLine("abcdefghij", 10)).toBe("abcdefghij");
    expect(firstLine("abcdefghijk", 10)).toBe("abcdefghi…");
    expect(firstLine("abcd efghijk", 6)).toBe("abcd…");
    expect(firstLine("👩‍💻👩‍💻👩‍💻👩‍💻", 3)).toBe("👩‍💻👩‍💻…");
    expect(firstLine("", 10)).toBe("");
  });

  it("[MSG-009] inboxTime: today's clock, Yesterday, the weekday within 7 days, Nov 14, Nov 14, 2025", () => {
    const utc = (iso: string) => inboxTime(new Date(iso), NOW, "UTC");
    expect(utc("2026-12-10T10:24:00Z")).toBe("10:24");
    expect(utc("2026-12-10T00:05:00Z")).toBe("00:05");
    expect(utc("2026-12-09T18:02:00Z")).toBe("Yesterday");
    expect(utc("2026-12-07T09:00:00Z")).toBe("Mon");
    expect(utc("2026-12-04T09:00:00Z")).toBe("Fri");
    expect(utc("2026-12-03T09:00:00Z")).toBe("Dec 3");
    expect(utc("2026-11-14T09:00:00Z")).toBe("Nov 14");
    expect(utc("2025-11-14T09:00:00Z")).toBe("Nov 14, 2025");
    // A clock-skewed future time reads as today.
    expect(utc("2026-12-10T12:30:00Z")).toBe("12:30");
  });

  it("[MSG-009] inboxTime follows the time zone's calendar day", () => {
    // 20:00 UTC on the 9th is 02:00 on the 10th in Dhaka (today there), but yesterday in UTC.
    const late = new Date("2026-12-09T20:00:00Z");
    expect(inboxTime(late, NOW, "UTC")).toBe("Yesterday");
    expect(inboxTime(late, NOW, "Asia/Dhaka")).toBe("02:00");
    expect(inboxTime(late, NOW, "America/Los_Angeles")).toBe("Yesterday");
  });

  it("[MSG-009] receivedLabel: Today, 10:24 / Yesterday, 18:02 / Nov 14, 10:24 (with the year before this one)", () => {
    const utc = (iso: string) => receivedLabel(new Date(iso), NOW, "UTC");
    expect(utc("2026-12-10T10:24:00Z")).toBe("Today, 10:24");
    expect(utc("2026-12-09T18:02:00Z")).toBe("Yesterday, 18:02");
    expect(utc("2026-11-14T10:24:00Z")).toBe("Nov 14, 10:24");
    expect(utc("2025-11-14T10:24:00Z")).toBe("Nov 14, 2025, 10:24");
    expect(receivedLabel(new Date("2026-12-09T20:00:00Z"), NOW, "Asia/Dhaka")).toBe("Today, 02:00");
  });

  it("[MSG-009] viaLabel names the form or the Contact page", () => {
    expect(viaLabel("section")).toBe("Let’s Talk form");
    expect(viaLabel("page")).toBe("Contact page");
  });

  it("[MSG-009] socialHandle: @ + the last path segment, or the host without www. for a website", () => {
    expect(socialHandle({ platform: "github", url: "https://github.com/alexrivera" })).toBe(
      "@alexrivera",
    );
    expect(socialHandle({ platform: "linkedin", url: "https://linkedin.com/in/alexrivera/" })).toBe(
      "@alexrivera",
    );
    expect(socialHandle({ platform: "facebook", url: "https://facebook.com/your-handle" })).toBe(
      "@your-handle",
    );
    expect(socialHandle({ platform: "x", url: "https://x.com/@sample?ref=1" })).toBe("@sample");
    expect(socialHandle({ platform: "website", url: "https://www.alexrivera.dev/about" })).toBe(
      "alexrivera.dev",
    );
    expect(socialHandle({ platform: "github", url: "https://github.com/" })).toBe("github.com");
  });

  it("[MSG-009] unreadLabel is singular for one", () => {
    expect(unreadLabel(1)).toBe("1 unread message");
    expect(unreadLabel(2)).toBe("2 unread messages");
    expect(unreadLabel(0)).toBe("0 unread messages");
  });

  it("[MSG-009] letsTalkSummary lists the shown parts, first letter capitalised", () => {
    const parts = {
      directInbox: true,
      availability: true,
      separator: true,
      form: true,
      connect: true,
    };
    expect(letsTalkSummary(parts)).toBe("Email, 3-step form, socials");
    expect(letsTalkSummary({ ...parts, directInbox: false })).toBe("3-step form, socials");
    expect(letsTalkSummary({ ...parts, directInbox: false, form: false })).toBe("Socials");
    expect(letsTalkSummary({ ...parts, directInbox: false, form: false, connect: false })).toBe(
      "Nothing to show yet",
    );
  });
});
