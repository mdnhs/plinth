import { describe, expect, it } from "vitest";
import { connectLinks, hasLetsTalkContent, letsTalkParts } from "../lib/visibility";
import { letsTalkContentOf } from "../server/public-view";
import { CONTACT_SETTINGS_DEFAULTS } from "../schemas/contact-settings";

const github = { platform: "github" as const, href: "https://github.com/alexrivera" };
const full = {
  email: "hello@alexrivera.dev",
  formEnabled: true,
  socials: [github],
  replyTimeLabel: "Usually replies within 24 hours",
  bookCall: { label: "Book a 15-min call", url: "https://cal.example.test/alex/15min" },
};
const nothing = {
  email: null,
  formEnabled: false,
  socials: [],
  replyTimeLabel: "",
  bookCall: null,
};

describe("Let's Talk visibility", () => {
  it("[MSG-011] everything configured shows every block", () => {
    expect(letsTalkParts(full)).toEqual({
      directInbox: true,
      availability: true,
      separator: true,
      form: true,
      connect: true,
    });
    expect(hasLetsTalkContent(full)).toBe(true);
  });

  it("[MSG-011] Direct inbox only with an email (a blank one counts as none)", () => {
    expect(letsTalkParts({ ...full, email: null }).directInbox).toBe(false);
    expect(letsTalkParts({ ...full, email: "   " }).directInbox).toBe(false);
  });

  it("[MSG-011] Availability only with a reply-time label or a Book a call link, inside Direct inbox", () => {
    expect(letsTalkParts({ ...full, replyTimeLabel: "", bookCall: null }).availability).toBe(false);
    expect(letsTalkParts({ ...full, bookCall: null }).availability).toBe(true);
    expect(letsTalkParts({ ...full, replyTimeLabel: " " }).availability).toBe(true);
    expect(letsTalkParts({ ...full, email: null }).availability).toBe(false);
  });

  it("[MSG-011] the separator only between Direct inbox and a block after it", () => {
    expect(letsTalkParts({ ...full, formEnabled: false }).separator).toBe(true);
    expect(letsTalkParts({ ...full, formEnabled: false, socials: [] }).separator).toBe(false);
    expect(letsTalkParts({ ...full, email: null }).separator).toBe(false);
  });

  it("[MSG-011] the form only while enabled", () => {
    expect(letsTalkParts({ ...full, formEnabled: false }).form).toBe(false);
    expect(letsTalkParts({ ...nothing, formEnabled: true })).toMatchObject({
      form: true,
      directInbox: false,
      connect: false,
    });
  });

  it("[MSG-011] Connect only with an enabled supported web link", () => {
    expect(letsTalkParts({ ...full, socials: [] }).connect).toBe(false);
    expect(
      letsTalkParts({ ...full, socials: [{ platform: "email", href: "mailto:a@example.com" }] })
        .connect,
    ).toBe(false);
    expect(
      letsTalkParts({ ...full, socials: [{ platform: "github", href: "javascript:alert(1)" }] })
        .connect,
    ).toBe(false);
    expect(
      connectLinks([
        { platform: "github", url: "https://github.com/alexrivera", enabled: true },
        { platform: "linkedin", url: "https://linkedin.com/in/alexrivera", enabled: false },
        { platform: "email", url: "hello@alexrivera.dev", enabled: true },
        { platform: "x", url: "javascript:alert(1)", enabled: true },
        { platform: "website", url: "https://www.alexrivera.dev", enabled: true },
      ]),
    ).toEqual([
      { platform: "github", href: "https://github.com/alexrivera", handle: "@alexrivera" },
      { platform: "website", href: "https://www.alexrivera.dev", handle: "alexrivera.dev" },
    ]);
  });

  it("[MSG-011] nothing configured has no content", () => {
    expect(hasLetsTalkContent(nothing)).toBe(false);
    expect(
      hasLetsTalkContent({ ...nothing, replyTimeLabel: "Soon", bookCall: full.bookCall }),
    ).toBe(false);
  });

  it("[MSG-011] the content read (getLetsTalkContent's builder) carries no empty part", () => {
    const content = letsTalkContentOf({
      settings: { ...CONTACT_SETTINGS_DEFAULTS, formEnabled: false },
      contactEmail: "  ",
      socialLinks: [{ id: "s1", platform: "github", url: "https://github.com/a", enabled: false }],
    });
    expect(content).toEqual({
      email: null,
      replyTimeLabel: "",
      bookCall: null,
      formEnabled: false,
      socials: [],
    });
    expect(hasLetsTalkContent(content)).toBe(false);
  });
});
