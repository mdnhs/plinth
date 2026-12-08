import { describe, expect, it } from "vitest";
import { EMPTY_RICH_TEXT } from "@/shared/lib/rich-text/normalize";
import type { RichTextDoc } from "@/shared/lib/rich-text/types";
import {
  countDirtyFooterFields,
  countDirtyPageFields,
  footerFormOf,
  footerPreview,
  footerSaveBody,
  lastUpdatedLine,
  metaCount,
  pageFormOf,
  pageLabel,
  pagePathLabel,
  pageSaveBody,
  updatedLabel,
  validateFooterForm,
  validatePageForm,
} from "../lib/admin";
import type { AdminPage } from "../schemas/pages";

const doc = (text: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});

function adminPage(overrides: Partial<AdminPage> = {}): AdminPage {
  return {
    key: "privacy",
    exists: true,
    title: "Privacy Policy",
    intro: "How this site handles your information.",
    body: doc("Policy"),
    visible: true,
    options: null,
    metaTitle: null,
    metaDescription: null,
    indexed: true,
    contentUpdatedAt: "2026-11-24T00:00:00.000Z",
    version: 3,
    public: true,
    status: "published",
    path: "/privacy",
    ...overrides,
  };
}

describe("pages admin helpers", () => {
  it("[PGS-035] counts each edited field once, About switches one by one", () => {
    const base = pageFormOf(
      adminPage({
        key: "about",
        options: { showExperience: true, showEducation: true, showStack: true },
      }),
    );
    expect(countDirtyPageFields(base, base)).toBe(0);
    const edited = {
      ...base,
      title: "About me",
      body: doc("Changed"),
      options: { showExperience: false, showEducation: true, showStack: false },
    };
    expect(countDirtyPageFields(edited, base)).toBe(4);
  });

  it("[PGS-035] a body that only normalizes differently is not an edit", () => {
    const base = pageFormOf(adminPage({ body: null }));
    expect(base.body).toEqual(EMPTY_RICH_TEXT);
    expect(countDirtyPageFields({ ...base, body: { type: "doc", content: [] } }, base)).toBe(0);
  });

  it("[PGS-035] counts the edited footer fields", () => {
    const base = footerFormOf({
      wordmark: null,
      copyrightHolder: "Alex Rivera",
      licenseLabel: null,
      licenseUrl: null,
      version: 1,
    });
    expect(base).toEqual({
      wordmark: "",
      copyrightHolder: "Alex Rivera",
      licenseLabel: "",
      licenseUrl: "",
    });
    expect(countDirtyFooterFields({ ...base, licenseUrl: "/license" }, base)).toBe(1);
  });

  it("[PGS-033] the save body carries the fields of the key and the version; an empty body is null", () => {
    const privacy = pageFormOf(adminPage());
    expect(pageSaveBody("privacy", { ...privacy, body: EMPTY_RICH_TEXT }, 3)).toEqual({
      title: "Privacy Policy",
      intro: "How this site handles your information.",
      body: null,
      visible: true,
      metaTitle: "",
      metaDescription: "",
      indexed: true,
      version: 3,
    });
    const about = pageFormOf(
      adminPage({
        key: "about",
        options: { showExperience: true, showEducation: false, showStack: true },
      }),
    );
    expect(pageSaveBody("about", about, 1)).toMatchObject({
      options: { showExperience: true, showEducation: false, showStack: true },
    });
    expect(pageSaveBody("not_found", { ...privacy, title: "Lost", intro: "Gone" }, 2)).toEqual({
      title: "Lost",
      intro: "Gone",
      version: 2,
    });
  });

  it("[PGS-033] Show on site without text is an inline error at visible", () => {
    const empty = { ...pageFormOf(adminPage()), body: EMPTY_RICH_TEXT };
    expect(validatePageForm("privacy", empty)).toEqual({
      visible: "Add the policy text before showing this page.",
    });
    const about = { ...pageFormOf(adminPage({ key: "about" })), intro: "", body: EMPTY_RICH_TEXT };
    expect(validatePageForm("about", about).visible).toBe(
      "Add an intro or some text before showing this page.",
    );
    expect(validatePageForm("privacy", { ...empty, visible: false })).toEqual({});
  });

  it("[PGS-034] the shared schema validates the title in the browser", () => {
    const form = { ...pageFormOf(adminPage()), title: "  " };
    expect(validatePageForm("privacy", form).title).toBe("Enter the title");
    expect(validatePageForm("not_found", { ...form, title: "" })).toEqual({});
  });

  it("[PGS-032] the footer form is validated by the shared schema", () => {
    const form = {
      wordmark: "A\nB\nC",
      copyrightHolder: "",
      licenseLabel: "",
      licenseUrl: "ftp://x",
    };
    expect(validateFooterForm(form)).toEqual({
      wordmark: "Use at most two lines",
      licenseUrl: "Use a full URL starting with https:// or a path starting with /",
    });
    expect(
      footerSaveBody(
        { wordmark: "", copyrightHolder: " Alex ", licenseLabel: "", licenseUrl: "" },
        4,
      ),
    ).toEqual({
      wordmark: null,
      copyrightHolder: " Alex ",
      licenseLabel: null,
      licenseUrl: null,
      version: 4,
    });
  });

  it("[PGS-032] the live preview reads the copyright and the shown legal links", () => {
    const preview = footerPreview(
      { wordmark: "", copyrightHolder: "", licenseLabel: "", licenseUrl: "https://x.dev/l" },
      { fullName: "Alex Rivera", siteTitle: "Alex" },
      [adminPage({ key: "privacy" }), adminPage({ key: "terms", public: false })],
      2026,
    );
    expect(preview).toEqual({
      copyright: "© 2026 Alex Rivera.",
      legal: ["License", "Privacy Policy"],
    });
    expect(
      footerPreview(
        { wordmark: "", copyrightHolder: "Rivera Ltd.", licenseLabel: "MIT", licenseUrl: "" },
        { fullName: "", siteTitle: "" },
        [],
        2027,
      ),
    ).toEqual({ copyright: "© 2027 Rivera Ltd.", legal: [] });
  });

  it("[PGS-031] names, paths and dates of the list rows", () => {
    expect(pageLabel("about")).toBe("About");
    expect(pageLabel("privacy")).toBe("Privacy Policy");
    expect(pageLabel("terms")).toBe("Terms");
    expect(pageLabel("not_found")).toBe("Not found page");
    expect(pagePathLabel("terms")).toBe("/terms");
    expect(pagePathLabel("not_found")).toBe("Shown for broken links");
    expect(updatedLabel("2026-11-24T23:30:00.000Z")).toBe("Updated Nov 24, 2026");
  });

  it("[PGS-033] the last-updated line and the meter counts in code points", () => {
    expect(lastUpdatedLine("2026-11-24T10:00:00.000Z")).toBe("Last updated · Nov 24, 2026");
    expect(lastUpdatedLine(null)).toBe("Not published yet");
    expect(metaCount("নাজমুল", 60)).toEqual({ count: 6, over: false, text: "6 / 60" });
    expect(metaCount("x".repeat(61), 60)).toEqual({ count: 61, over: true, text: "61 / 60" });
  });
});
