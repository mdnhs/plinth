import { describe, expect, it } from "vitest";
import { EMPTY_RICH_TEXT, isEmptyRichText, normalizeRichText } from "./normalize";
import { richTextInputSchema } from "./schema";
import type { RichTextDoc } from "./types";

const KEY = "uploads/2026/0f8fad5b-d9cb-469f-a165-70867728950e.webp";
const p = (text: string) => ({
  type: "paragraph" as const,
  content: [{ type: "text" as const, text }],
});
const doc = (...content: unknown[]) => ({ type: "doc", content });

describe("normalizeRichText", () => {
  it("[RTE-002] keeps every node and mark type of the RTE-001 set unchanged", () => {
    const input: RichTextDoc = {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title" }] },
        { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "Sub" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "b", marks: [{ type: "bold" }] },
            { type: "text", text: "i", marks: [{ type: "italic" }] },
            { type: "text", text: "u", marks: [{ type: "underline" }] },
            { type: "hardBreak" },
            { type: "text", text: "c", marks: [{ type: "code" }] },
            {
              type: "text",
              text: "l",
              marks: [{ type: "link", attrs: { href: "https://a.dev" } }],
            },
          ],
        },
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [p("one")] }],
        },
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [{ type: "listItem", content: [p("two")] }],
        },
        { type: "blockquote", content: [p("quote")] },
        {
          type: "codeBlock",
          attrs: { language: "ts" },
          content: [{ type: "text", text: "const a = 1;\nconst b = 2;" }],
        },
        {
          type: "image",
          attrs: { src: KEY, alt: "Team photo", width: 800, height: 600, decorative: false },
        },
      ],
    };
    expect(normalizeRichText(input)).toEqual(input);
  });

  it("[RTE-002] drops unknown nodes and keeps their text", () => {
    const out = normalizeRichText(
      doc(
        { type: "table", content: [{ type: "tableRow", content: [p("cell text")] }] },
        {
          type: "paragraph",
          content: [{ type: "mention", content: [{ type: "text", text: "@x" }] }],
        },
        { type: "horizontalRule" },
      ),
    );
    expect(out).toEqual(doc(p("cell text"), p("@x")));
  });

  it("[RTE-002] drops unknown marks and attributes", () => {
    const out = normalizeRichText(
      doc({
        type: "paragraph",
        attrs: { textAlign: "center", style: "color:red" },
        content: [
          {
            type: "text",
            text: "x",
            marks: [{ type: "strike" }, { type: "bold", attrs: { onclick: "alert(1)" } }],
          },
        ],
      }),
    );
    expect(out).toEqual(
      doc({ type: "paragraph", content: [{ type: "text", text: "x", marks: [{ type: "bold" }] }] }),
    );
  });

  it("[RTE-002] maps heading levels outside 2 and 3 and wraps stray inline content", () => {
    const out = normalizeRichText(
      doc(
        { type: "heading", attrs: { level: 1 }, content: [{ type: "text", text: "a" }] },
        { type: "heading", attrs: { level: 6 }, content: [{ type: "text", text: "b" }] },
        { type: "text", text: "loose" },
      ),
    );
    expect(out).toEqual(
      doc(
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "a" }] },
        { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "b" }] },
        p("loose"),
      ),
    );
  });

  it("[RTE-002] repairs list structure so the document stays valid", () => {
    const out = normalizeRichText(
      doc(
        { type: "bulletList", content: [p("not an item"), { type: "listItem", content: [] }] },
        { type: "orderedList", content: [] },
      ),
    );
    expect(out).toEqual(
      doc({
        type: "bulletList",
        content: [
          { type: "listItem", content: [p("not an item")] },
          { type: "listItem", content: [{ type: "paragraph" }] },
        ],
      }),
    );
  });

  it("[RTE-002] flattens nesting deeper than 8 levels into paragraphs", () => {
    let node: unknown = p("deep");
    for (let i = 0; i < 6; i += 1) {
      node = { type: "bulletList", content: [{ type: "listItem", content: [p(`l${i}`), node] }] };
    }
    const out = normalizeRichText(doc(node));
    const depth = (n: { content?: unknown[] }, d = 0): number =>
      Math.max(d, ...(n.content ?? []).map((c) => depth(c as { content?: unknown[] }, d + 1)));
    expect(depth(out)).toBeLessThanOrEqual(9); // text nodes sit one below the deepest block (8)
    expect(JSON.stringify(out)).toContain("deep");
  });

  it("[RTE-002] is idempotent and turns anything that is not a document into an empty one", () => {
    const messy = doc({
      type: "weird",
      content: [{ type: "text", text: "a", marks: [{ type: "x" }] }],
    });
    const once = normalizeRichText(messy);
    expect(normalizeRichText(once)).toEqual(once);
    expect(normalizeRichText(null)).toEqual(EMPTY_RICH_TEXT);
    expect(normalizeRichText("<p>x</p>")).toEqual(EMPTY_RICH_TEXT);
    expect(normalizeRichText({ type: "paragraph" })).toEqual(EMPTY_RICH_TEXT);
  });

  it("[RTE-003] keeps https, http, mailto, site-relative and fragment links", () => {
    for (const href of [
      "https://example.com/a?b=1",
      "http://x.dev",
      "mailto:me@x.dev",
      "/blog/post",
      "#top",
    ]) {
      const out = normalizeRichText(
        doc({
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "l",
              marks: [{ type: "link", attrs: { href, target: "_self" } }],
            },
          ],
        }),
      );
      expect(out.content[0]).toEqual({
        type: "paragraph",
        content: [{ type: "text", text: "l", marks: [{ type: "link", attrs: { href } }] }],
      });
    }
  });

  it("[RTE-003] removes the link mark for javascript:, data:, protocol-relative and other hrefs", () => {
    for (const href of [
      "javascript:alert(1)",
      " JaVaScRiPt:alert(1)",
      "java\tscript:alert(1)",
      "data:text/html,<script>alert(1)</script>",
      "vbscript:x",
      "//evil.example",
      "/\\evil.example",
      "ftp://x.dev",
      "relative/path",
      "",
      42,
    ]) {
      const out = normalizeRichText(
        doc({
          type: "paragraph",
          content: [{ type: "text", text: "l", marks: [{ type: "link", attrs: { href } }] }],
        }),
      );
      expect(out).toEqual(doc(p("l")));
    }
  });

  it("[RTE-004] keeps an image only with an upload key, alt text (or decorative) and a size", () => {
    const img = (attrs: Record<string, unknown>) =>
      normalizeRichText(doc({ type: "image", attrs }));
    expect(img({ src: KEY, alt: "A", width: 10, height: 5 })).toEqual(
      doc({
        type: "image",
        attrs: { src: KEY, alt: "A", width: 10, height: 5, decorative: false },
      }),
    );
    expect(img({ src: KEY, alt: "", decorative: true, width: 10, height: 5 })).toEqual(
      doc({ type: "image", attrs: { src: KEY, alt: "", width: 10, height: 5, decorative: true } }),
    );
    expect(img({ src: "https://evil.example/x.png", alt: "A", width: 10, height: 5 })).toEqual(
      EMPTY_RICH_TEXT,
    );
    expect(img({ src: "data:image/png;base64,AAAA", alt: "A", width: 10, height: 5 })).toEqual(
      EMPTY_RICH_TEXT,
    );
    expect(img({ src: `../${KEY}`, alt: "A", width: 10, height: 5 })).toEqual(EMPTY_RICH_TEXT);
    expect(img({ src: KEY, alt: "", width: 10, height: 5 })).toEqual(EMPTY_RICH_TEXT);
    expect(img({ src: KEY, alt: "A" })).toEqual(EMPTY_RICH_TEXT);
  });

  it("[RTE-002] cutting a long alt text is idempotent and never splits a surrogate pair", () => {
    const altOf = (alt: string) => {
      const value = doc({ type: "image", attrs: { src: KEY, alt, width: 1, height: 1 } });
      const once = normalizeRichText(value);
      expect(normalizeRichText(once)).toEqual(once);
      expect(richTextInputSchema.safeParse(value).success).toBe(true);
      return (once.content[0] as { attrs: { alt: string } }).attrs.alt;
    };
    expect(altOf(`${"a".repeat(499)} tail`)).toBe("a".repeat(499));
    expect(altOf(`  ${"a".repeat(499)}\u{1F600}x`)).toBe("a".repeat(499));
    expect(altOf(`${"a".repeat(498)}\u{1F600}x`)).toBe(`${"a".repeat(498)}\u{1F600}`);
    expect(altOf(`${"a".repeat(498)} \u{1F600}`)).toBe("a".repeat(498));
  });

  it("[RTE-004] drops images inside inline content", () => {
    const out = normalizeRichText(
      doc({
        type: "paragraph",
        content: [
          { type: "text", text: "a" },
          { type: "image", attrs: { src: KEY, alt: "A", width: 1, height: 1 } },
        ],
      }),
    );
    expect(out).toEqual(doc(p("a")));
  });
});

describe("isEmptyRichText", () => {
  it("[RTE-020] is true for empty documents and whitespace, false for text or an image", () => {
    expect(isEmptyRichText(EMPTY_RICH_TEXT)).toBe(true);
    expect(isEmptyRichText(doc(p("   "), { type: "paragraph" }))).toBe(true);
    expect(isEmptyRichText(null)).toBe(true);
    expect(isEmptyRichText(doc(p("x")))).toBe(false);
    expect(
      isEmptyRichText(doc({ type: "image", attrs: { src: KEY, alt: "A", width: 1, height: 1 } })),
    ).toBe(false);
  });
});

describe("normalizeRichText on hostile nesting", () => {
  const LEVELS = 10_000;
  const nest = (wrap: (inner: unknown) => unknown, leaf: unknown) => {
    let node = leaf;
    for (let i = 0; i < LEVELS; i += 1) node = wrap(node);
    return node;
  };
  const text = { type: "text", text: "deep" };
  const cases: [string, unknown][] = [
    ["unknown blocks", doc(nest((n) => ({ type: "section", content: [n] }), p("deep")))],
    ["list items", doc(nest((n) => ({ type: "listItem", content: [n] }), p("deep")))],
    ["blockquotes", doc(nest((n) => ({ type: "blockquote", content: [n] }), p("deep")))],
    [
      "bullet lists",
      doc(
        nest(
          (n) => ({ type: "bulletList", content: [{ type: "listItem", content: [n] }] }),
          p("deep"),
        ),
      ),
    ],
    [
      "unknown inline wrappers",
      doc({ type: "paragraph", content: [nest((n) => ({ type: "span", content: [n] }), text)] }),
    ],
    [
      "inline wrappers in a heading with a string level",
      doc({
        type: "heading",
        attrs: { level: "x" },
        content: [nest((n) => ({ type: "span", content: [n] }), text)],
      }),
    ],
    [
      "code blocks",
      doc({ type: "codeBlock", content: [nest((n) => ({ type: "x", content: [n] }), text)] }),
    ],
  ];

  for (const [name, value] of cases) {
    it(`[RTE-002] returns a bounded document for ${LEVELS} levels of ${name}`, () => {
      const out = normalizeRichText(value);
      const depth = (n: unknown): number => {
        const c = (n as { content?: unknown[] }).content ?? [];
        return 1 + Math.max(0, ...c.map(depth));
      };
      expect(depth(out)).toBeLessThanOrEqual(10);
      expect(normalizeRichText(out)).toEqual(out);
      expect(isEmptyRichText(value)).toBe(isEmptyRichText(out));
    });
  }
});

describe("image keys", () => {
  it("[RTE-004] only image uploads (jpg, png, webp, avif) are images, never a pdf key", () => {
    const img = (src: string) =>
      normalizeRichText(doc({ type: "image", attrs: { src, alt: "A", width: 1, height: 1 } }));
    for (const ext of ["jpg", "png", "webp", "avif"]) {
      const src = KEY.replace(/webp$/, ext);
      expect(img(src).content[0]).toMatchObject({ type: "image", attrs: { src } });
    }
    expect(img(KEY.replace(/webp$/, "pdf"))).toEqual(EMPTY_RICH_TEXT);
  });
});
