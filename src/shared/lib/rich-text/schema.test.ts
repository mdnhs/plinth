import { describe, expect, it } from "vitest";
import { RICH_TEXT_MAX_CHARS, richTextDocSchema, richTextInputSchema } from "./schema";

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
