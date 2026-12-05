import { describe, expect, it } from "vitest";
import { toPlainText } from "./plain-text";

const p = (text: string) => ({ type: "paragraph", content: [{ type: "text", text }] });
const doc = (...content: unknown[]) => ({ type: "doc", content });

describe("toPlainText", () => {
  it("[RTE-022] joins blocks, list items and line breaks with single spaces", () => {
    const value = doc(
      {
        type: "heading",
        attrs: { level: 2 },
        content: [{ type: "text", text: "Key contributions" }],
      },
      {
        type: "bulletList",
        content: [
          { type: "listItem", content: [p("Design  systems")] },
          { type: "listItem", content: [p("Build AI workflows")] },
        ],
      },
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Line one" },
          { type: "hardBreak" },
          { type: "text", text: "line two", marks: [{ type: "bold" }] },
        ],
      },
    );
    expect(toPlainText(value, 500)).toBe(
      "Key contributions Design systems Build AI workflows Line one line two",
    );
  });

  it("[RTE-022] cuts at a word boundary and adds an ellipsis within the limit", () => {
    const value = doc(p("Own features end-to-end from planning through deployment"));
    const out = toPlainText(value, 30);
    expect(out).toBe("Own features end-to-end from…");
    expect(out.length).toBeLessThanOrEqual(30);
    expect(toPlainText(value, 1000)).toBe(
      "Own features end-to-end from planning through deployment",
    );
  });

  it("[RTE-022] cuts a single long word hard and returns an empty string for an empty or hostile value", () => {
    expect(toPlainText(doc(p("abcdefghijklmnop")), 6)).toBe("abcde…");
    expect(toPlainText(doc(), 10)).toBe("");
    expect(toPlainText(null, 10)).toBe("");
    expect(
      toPlainText(doc({ type: "script", content: [{ type: "text", text: "kept text" }] }), 50),
    ).toBe("kept text");
  });
});
