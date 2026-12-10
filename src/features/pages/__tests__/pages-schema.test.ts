import { describe, expect, it } from "vitest";
import {
  PAGES_LIMITS,
  footerInputSchema,
  footerSaveInputSchema,
  pageIndexedInputSchema,
  pageInputSchema,
  pageKeySchema,
  pageSaveInputSchema,
  pagesMediaProcessInputSchema,
} from "../schemas/pages";

const KEY = "uploads/2026/00000000-0000-4000-8000-000000000001";
const doc = (text: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const EMPTY_DOC = { type: "doc", content: [{ type: "paragraph" }] };

const content = (over: Record<string, unknown> = {}) => ({
  title: "Privacy Policy",
  intro: "How this site handles your information.",
  body: doc("Text"),
  visible: true,
  metaTitle: "",
  metaDescription: "",
  indexed: true,
  ...over,
});

const paths = (result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }) =>
  result.success ? [] : result.error!.issues.map((issue) => issue.path.map(String).join("."));

describe("pages schemas", () => {
  it("[PGS-006] the page keys are exactly about, privacy, terms and not_found", () => {
    for (const key of ["about", "privacy", "terms", "not_found"]) {
      expect(pageKeySchema.safeParse(key).success, key).toBe(true);
    }
    for (const key of ["contact", "footer", "About", ""]) {
      expect(pageKeySchema.safeParse(key).success, key).toBe(false);
    }
  });

  it("[PGS-006] the title is 1..80 code points after trimming, in any script", () => {
    const schema = pageInputSchema("privacy");
    expect(paths(schema.safeParse(content({ title: "   " })))).toEqual(["title"]);
    // 80 Bengali letters (each one code point, some two UTF-16 units) are accepted; 81 are not.
    expect(schema.safeParse(content({ title: "ক".repeat(80) })).success).toBe(true);
    expect(paths(schema.safeParse(content({ title: "ক".repeat(81) })))).toEqual(["title"]);
    // Code points, not UTF-16 units: 80 emoji (160 units) fit.
    expect(schema.safeParse(content({ title: "😀".repeat(80) })).success).toBe(true);
    const parsed = schema.parse(content({ title: "  Privacy  " }));
    expect(parsed.title).toBe("Privacy");
  });

  it("[PGS-006] the intro is 0..240, the meta title 0..120 and the meta description 0..320 code points", () => {
    const schema = pageInputSchema("about");
    expect(PAGES_LIMITS).toMatchObject({ intro: 240, metaTitle: 120, metaDescription: 320 });
    expect(schema.safeParse(content({ intro: "😀".repeat(240) })).success).toBe(true);
    expect(
      paths(
        schema.safeParse(
          content({
            intro: "a".repeat(241),
            metaTitle: "a".repeat(121),
            metaDescription: "a".repeat(321),
          }),
        ),
      ).sort(),
    ).toEqual(["intro", "metaDescription", "metaTitle"]);
    // Past the meters' 60 / 160 the save is not blocked.
    expect(
      schema.safeParse(content({ metaTitle: "a".repeat(120), metaDescription: "a".repeat(320) }))
        .success,
    ).toBe(true);
  });

  it("[PGS-006] empty meta fields are stored as null (the fallback applies) and parse again to themselves", () => {
    const schema = pageInputSchema("terms");
    const parsed = schema.parse(content({ metaTitle: "  ", metaDescription: "" }));
    expect(parsed).toMatchObject({ metaTitle: null, metaDescription: null });
    expect(schema.parse(parsed)).toEqual(parsed);
  });

  it("[PGS-006] options are accepted on about only", () => {
    const options = { showExperience: true, showEducation: false, showStack: true };
    expect(pageInputSchema("about").safeParse(content({ options })).success).toBe(true);
    expect(paths(pageInputSchema("privacy").safeParse(content({ options })))).toEqual([""]);
    expect(
      paths(pageInputSchema("about").safeParse(content({ options: { showExperience: true } }))),
    ).toEqual(["options.showEducation", "options.showStack"]);
  });

  it("[PGS-006] Privacy and Terms cannot be shown without body text: 400 at visible with the policy message", () => {
    for (const key of ["privacy", "terms"] as const) {
      for (const body of [null, EMPTY_DOC]) {
        const result = pageInputSchema(key).safeParse(content({ body }));
        expect(result.success, `${key} ${JSON.stringify(body)}`).toBe(false);
        expect(result.error!.issues).toEqual([
          expect.objectContaining({
            path: ["visible"],
            message: "Add the policy text before showing this page.",
          }),
        ]);
      }
      // An intro alone is not enough for a legal page; hidden pages may be empty.
      expect(pageInputSchema(key).safeParse(content({ body: null, intro: "x" })).success).toBe(
        false,
      );
      expect(pageInputSchema(key).safeParse(content({ body: null, visible: false })).success).toBe(
        true,
      );
    }
  });

  it("[PGS-006] About cannot be shown without an intro or body text: 400 at visible with the About message", () => {
    const schema = pageInputSchema("about");
    const result = schema.safeParse(content({ intro: " ", body: EMPTY_DOC }));
    expect(result.error!.issues).toEqual([
      expect.objectContaining({
        path: ["visible"],
        message: "Add an intro or some text before showing this page.",
      }),
    ]);
    expect(schema.safeParse(content({ intro: "Hi", body: null })).success).toBe(true);
    expect(schema.safeParse(content({ intro: "", body: doc("Hi") })).success).toBe(true);
  });

  it("[PGS-006] the body is normalized by the shared rich text pipeline and images must be processed variants", () => {
    const schema = pageInputSchema("privacy");
    const unsafe = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "x",
              marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
            },
          ],
        },
      ],
    };
    const parsed = schema.parse(content({ body: unsafe }));
    expect(JSON.stringify(parsed)).not.toContain("javascript");
    const image = (src: string) => ({
      type: "doc",
      content: [
        { type: "image", attrs: { src, alt: "A photo", width: 10, height: 10 } },
        doc("x").content[0],
      ],
    });
    expect(schema.safeParse(content({ body: image(`${KEY}-w1600.webp`) })).success).toBe(true);
    expect(paths(schema.safeParse(content({ body: image(`${KEY}.png`) })))).toEqual(["body"]);
  });

  it("[PGS-006] not_found takes only title and intro, each 0..80 and 0..240, empty allowed", () => {
    const schema = pageInputSchema("not_found");
    expect(schema.parse({ title: "", intro: "" })).toEqual({ title: "", intro: "" });
    expect(
      paths(schema.safeParse({ title: "a".repeat(81), intro: "a".repeat(241) })).sort(),
    ).toEqual(["intro", "title"]);
    expect(paths(schema.safeParse({ title: "x", intro: "y", visible: true }))).toEqual([""]);
    expect(paths(schema.safeParse({ title: "x", intro: "y", body: null }))).toEqual([""]);
  });

  it("[PGS-006] the save body adds a version from 0 to the int4 maximum", () => {
    const schema = pageSaveInputSchema("terms");
    expect(schema.safeParse({ ...content(), version: 0 }).success).toBe(true);
    expect(paths(schema.safeParse({ ...content(), version: -1 }))).toEqual(["version"]);
    expect(paths(schema.safeParse({ ...content(), version: 2_147_483_648 }))).toEqual(["version"]);
    expect(paths(schema.safeParse(content()))).toEqual(["version"]);
    expect(paths(pageIndexedInputSchema.safeParse({ indexed: "yes", version: 1 }))).toEqual([
      "indexed",
    ]);
  });

  it("[PGS-006] the footer wordmark is 0..40 code points with at most one line break, empty = null", () => {
    const parse = (wordmark: unknown) =>
      footerInputSchema.safeParse({
        wordmark,
        copyrightHolder: "",
        licenseLabel: "",
        licenseUrl: "",
      });
    expect(parse(" Alex \r\n Rivera ").data?.wordmark).toBe("Alex\nRivera");
    expect(parse("").data?.wordmark).toBeNull();
    expect(parse(null).data?.wordmark).toBeNull();
    expect(paths(parse("a\nb\nc"))).toEqual(["wordmark"]);
    expect(parse("😀".repeat(40)).success).toBe(true);
    expect(paths(parse("a".repeat(41)))).toEqual(["wordmark"]);
  });

  it("[PGS-006] the footer copyright name is 0..80 and the license label 0..24 code points, empty = null", () => {
    const base = { wordmark: "", copyrightHolder: "", licenseLabel: "", licenseUrl: "" };
    expect(footerInputSchema.parse(base)).toEqual({
      wordmark: null,
      copyrightHolder: null,
      licenseLabel: null,
      licenseUrl: null,
    });
    expect(
      paths(
        footerInputSchema.safeParse({
          ...base,
          copyrightHolder: "a".repeat(81),
          licenseLabel: "a".repeat(25),
        }),
      ).sort(),
    ).toEqual(["copyrightHolder", "licenseLabel"]);
    expect(footerInputSchema.safeParse({ ...base, copyrightHolder: "ক".repeat(80) }).success).toBe(
      true,
    );
  });

  it("[PGS-006] the license URL is empty, an http(s) URL or a site path; nothing else", () => {
    const parse = (licenseUrl: string) =>
      footerInputSchema.safeParse({
        wordmark: "",
        copyrightHolder: "",
        licenseLabel: "",
        licenseUrl,
      });
    for (const ok of [
      "",
      "https://creativecommons.org/licenses/by/4.0/",
      "http://x.test",
      "/license",
    ]) {
      expect(parse(ok).success, ok).toBe(true);
    }
    for (const bad of [
      "javascript:alert(1)",
      "mailto:a@b.c",
      "//evil.example",
      "/\\evil",
      "#top",
      "ftp://x.test",
      "creativecommons.org",
      "https://a b.test",
    ]) {
      expect(paths(parse(bad)), bad).toEqual(["licenseUrl"]);
    }
  });

  it("[PGS-006] the footer save body needs a version and refuses unknown fields with their paths", () => {
    const base = { wordmark: "", copyrightHolder: "", licenseLabel: "", licenseUrl: "" };
    expect(footerSaveInputSchema.safeParse({ ...base, version: 0 }).success).toBe(true);
    expect(paths(footerSaveInputSchema.safeParse(base))).toEqual(["version"]);
    expect(paths(footerSaveInputSchema.safeParse({ ...base, version: 0, extra: 1 }))).toEqual([""]);
  });

  it("[PGS-007] body image processing takes an original JPG, PNG or WebP upload only", () => {
    expect(
      pagesMediaProcessInputSchema.safeParse({ kind: "photo", key: `${KEY}.png` }).success,
    ).toBe(true);
    for (const body of [
      { kind: "photo", key: `${KEY}.pdf` },
      { kind: "photo", key: `${KEY}-w1600.webp` },
      { kind: "logo", key: `${KEY}.png` },
    ]) {
      expect(pagesMediaProcessInputSchema.safeParse(body).success, JSON.stringify(body)).toBe(
        false,
      );
    }
  });
});
