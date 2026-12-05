import { describe, expect, it } from "vitest";
import { normalizeRichText } from "./normalize";
import {
  RICH_TEXT_MAX_CHARS,
  RICH_TEXT_MAX_IMAGES,
  RICH_TEXT_MAX_NODES,
  richTextDocSchema,
  richTextInputSchema,
} from "./schema";

const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const doc = (...content: unknown[]) => ({ type: "doc", content });

describe("richTextDocSchema", () => {
  it("[RTE-002] accepts a document made only of RTE-001 nodes, marks and attributes", () => {
    const value = doc(
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "T" }] },
      p("x"),
      { type: "bulletList", content: [{ type: "listItem", content: [p("y")] }] },
    );
    expect(richTextDocSchema.safeParse(value).success).toBe(true);
  });

  it("[RTE-002] rejects unknown node types, unknown marks and extra attributes", () => {
    expect(richTextDocSchema.safeParse(doc({ type: "table" })).success).toBe(false);
    expect(
      richTextDocSchema.safeParse(
        doc({
          type: "paragraph",
          content: [{ type: "text", text: "a", marks: [{ type: "strike" }] }],
        }),
      ).success,
    ).toBe(false);
    expect(
      richTextDocSchema.safeParse(doc({ type: "paragraph", attrs: { style: "x" }, content: [] }))
        .success,
    ).toBe(false);
    expect(richTextDocSchema.safeParse(doc({ type: "heading", attrs: { level: 1 } })).success).toBe(
      false,
    );
  });

  it("[RTE-002] rejects more than 20,000 characters of text", () => {
    const at = doc(p("a".repeat(RICH_TEXT_MAX_CHARS)));
    const over = doc(p("a".repeat(RICH_TEXT_MAX_CHARS)), p("b"));
    expect(RICH_TEXT_MAX_CHARS).toBe(20_000);
    expect(richTextDocSchema.safeParse(at).success).toBe(true);
    expect(richTextDocSchema.safeParse(over).success).toBe(false);
  });

  it("[RTE-002] rejects nesting deeper than 8", () => {
    let node: unknown = p("deep");
    for (let i = 0; i < 4; i += 1) {
      node = { type: "bulletList", content: [{ type: "listItem", content: [p(`l${i}`), node] }] };
    }
    expect(richTextDocSchema.safeParse(doc(node)).success).toBe(false);
    let ok: unknown = p("deep");
    for (let i = 0; i < 3; i += 1) {
      ok = { type: "bulletList", content: [{ type: "listItem", content: [p(`l${i}`), ok] }] };
    }
    expect(richTextDocSchema.safeParse(doc(ok)).success).toBe(true);
  });

  it("[RTE-002] the input schema normalizes before validating (the save path)", () => {
    const parsed = richTextInputSchema.parse(
      doc({
        type: "paragraph",
        content: [
          {
            type: "text",
            text: "x",
            marks: [{ type: "link", attrs: { href: "javascript:alert(1)" } }],
          },
        ],
      }),
    );
    expect(parsed).toEqual(doc(p("x")));
    expect(richTextInputSchema.safeParse(doc(p("a".repeat(RICH_TEXT_MAX_CHARS + 1)))).success).toBe(
      false,
    );
  });
});

describe("richTextDocSchema size caps", () => {
  const KEY = "uploads/2026/0f8fad5b-d9cb-469f-a165-70867728950e.webp";
  const image = {
    type: "image",
    attrs: { src: KEY, alt: "A", width: 1, height: 1, decorative: false },
  };

  it("[RTE-002] caps the node count at 5,000 and the image count at 100", () => {
    expect(RICH_TEXT_MAX_NODES).toBe(5_000);
    expect(RICH_TEXT_MAX_IMAGES).toBe(100);
    const images = (n: number) => ({
      type: "doc",
      content: Array.from({ length: n }, () => image),
    });
    expect(richTextDocSchema.safeParse(images(100)).success).toBe(true);
    expect(richTextDocSchema.safeParse(images(101)).success).toBe(false);
    const paragraphs = (n: number) => ({
      type: "doc",
      content: Array.from({ length: n }, () => p("x")),
    });
    expect(richTextDocSchema.safeParse(paragraphs(2_499)).success).toBe(true); // 1 + 2,499 x 2 nodes
    expect(richTextDocSchema.safeParse(paragraphs(2_500)).success).toBe(false);
  });

  it("[RTE-002] rejects 200,000 hard breaks and 50,000 images quickly, on both schemas", () => {
    const breaks = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: Array.from({ length: 200_000 }, () => ({ type: "hardBreak" })),
        },
      ],
    };
    const images = { type: "doc", content: Array.from({ length: 50_000 }, () => image) };
    for (const value of [breaks, images]) {
      const started = performance.now();
      expect(richTextDocSchema.safeParse(value).success).toBe(false);
      expect(richTextInputSchema.safeParse(value).success).toBe(false);
      expect(performance.now() - started).toBeLessThan(500);
    }
  });

  it("[RTE-002] counts raw nodes before normalizing, even ones that would be dropped", () => {
    const value = doc(...Array.from({ length: RICH_TEXT_MAX_NODES }, () => ({ type: "unknown" })));
    expect(richTextDocSchema.safeParse(normalizeRichText(value)).success).toBe(true);
    const result = richTextInputSchema.safeParse(value);
    expect(result.error?.issues.map((i) => i.message)).toEqual([
      "Rich text has more than 5000 nodes",
    ]);
  });

  it("[RTE-002] rejects 10,000 nested levels without throwing", () => {
    let node: unknown = p("deep");
    for (let i = 0; i < 10_000; i += 1) node = { type: "blockquote", content: [node] };
    expect(() => richTextDocSchema.safeParse(doc(node))).not.toThrow();
    expect(richTextDocSchema.safeParse(doc(node)).success).toBe(false);
    expect(() => richTextInputSchema.safeParse(doc(node))).not.toThrow();
  });
});
