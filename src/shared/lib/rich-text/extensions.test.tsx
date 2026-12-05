// jsdom project: Tiptap parses pasted HTML with the browser DOMParser, as in the editor.
import { generateHTML, generateJSON, getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { richTextExtensions } from "./extensions";
import { normalizeRichText } from "./normalize";
import { richTextToHtml } from "./render-html";

const KEY = "uploads/2026/0f8fad5b-d9cb-469f-a165-70867728950e.webp";

describe("richTextExtensions", () => {
  it("[RTE-001] registers exactly the RTE-001 nodes and marks", () => {
    const schema = getSchema(richTextExtensions());
    expect(Object.keys(schema.nodes).sort()).toEqual(
      [
        "blockquote",
        "bulletList",
        "codeBlock",
        "doc",
        "hardBreak",
        "heading",
        "image",
        "listItem",
        "orderedList",
        "paragraph",
        "text",
      ].sort(),
    );
    expect(Object.keys(schema.marks).sort()).toEqual(
      ["bold", "code", "italic", "link", "underline"].sort(),
    );
  });

  it("[RTE-001] headings are limited to levels 2 and 3", () => {
    const json = generateJSON("<h1>a</h1><h2>b</h2><h3>c</h3><h4>d</h4>", richTextExtensions());
    const levels = (json.content as { type: string; attrs?: { level: number } }[]).map((n) =>
      n.type === "heading" ? n.attrs?.level : n.type,
    );
    expect(levels.every((l) => l === 2 || l === 3 || l === "paragraph")).toBe(true);
    expect(levels).toContain(2);
    expect(levels).toContain(3);
  });
});

describe("pasted HTML", () => {
  const hostile = [
    "<style>p{color:red}</style>",
    '<script>alert("x")</script>',
    '<p onclick="alert(1)" style="color:red">Hello <b onmouseover="steal()">bold</b>',
    ' <a href="javascript:alert(1)">bad link</a> <a href="https://ok.dev" target="_self" onclick="x()">good link</a></p>',
    '<iframe src="https://evil.example"></iframe>',
    "<marquee>moving</marquee>",
    '<img src="https://evil.example/track.png" alt="remote">',
    '<img src="data:image/png;base64,AAAA" alt="inline">',
    `<img src="https://cdn.example/${KEY}" data-key="${KEY}" alt="Ours" width="800" height="600">`,
    "<table><tr><td>cell</td></tr></table>",
  ].join("");

  it("[RTE-005] keeps only the allowed structure and text in the stored JSON", () => {
    const stored = normalizeRichText(generateJSON(hostile, richTextExtensions()));
    const text = JSON.stringify(stored);
    expect(text).not.toMatch(/script|onclick|onmouseover|iframe|style|javascript|evil|data:/i);
    expect(stored.content).toEqual([
      {
        type: "paragraph",
        content: [
          { type: "text", text: "Hello " },
          { type: "text", text: "bold", marks: [{ type: "bold" }] },
          { type: "text", text: " bad link " },
          {
            type: "text",
            text: "good link",
            marks: [{ type: "link", attrs: { href: "https://ok.dev" } }],
          },
        ],
      },
      { type: "paragraph", content: [{ type: "text", text: "moving" }] },
      {
        type: "image",
        attrs: { src: KEY, alt: "Ours", width: 800, height: 600, decorative: false },
      },
      { type: "paragraph", content: [{ type: "text", text: "cell" }] },
    ]);
  });

  it("[RTE-005] renders the pasted content without scripts, handlers, frames or styles", () => {
    const stored = normalizeRichText(generateJSON(hostile, richTextExtensions()));
    const html = richTextToHtml(stored, { mediaBaseUrl: "https://cdn.example" });
    expect(html).not.toMatch(
      /<script|<style|<iframe|<marquee|<table|\son\w+=|style=|javascript:|evil/i,
    );
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain(`src="https://cdn.example/${KEY}"`);
  });
});

describe("server renderer parity", () => {
  it("[RTE-020] richTextToHtml gives the markup of Tiptap's own renderer for the whole set", () => {
    const doc = normalizeRichText({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Title & <x>" }] },
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "a",
              marks: [{ type: "bold" }, { type: "italic" }, { type: "underline" }],
            },
            { type: "hardBreak" },
            { type: "text", text: "c", marks: [{ type: "code" }] },
            {
              type: "text",
              text: "e",
              marks: [{ type: "link", attrs: { href: 'https://e.dev/?q="1"' } }, { type: "bold" }],
            },
            {
              type: "text",
              text: "i",
              marks: [{ type: "italic" }, { type: "link", attrs: { href: "/in" } }],
            },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 4 },
          content: [
            {
              type: "listItem",
              content: [
                { type: "paragraph", content: [{ type: "text", text: "o" }] },
                {
                  type: "bulletList",
                  content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
                },
              ],
            },
          ],
        },
        {
          type: "blockquote",
          content: [{ type: "paragraph", content: [{ type: "text", text: "q" }] }],
        },
        {
          type: "codeBlock",
          attrs: { language: "ts" },
          content: [{ type: "text", text: "a < b\n" }],
        },
        { type: "image", attrs: { src: KEY, alt: 'A "q"', width: 8, height: 6 } },
        { type: "image", attrs: { src: KEY, alt: "", decorative: true, width: 8, height: 6 } },
      ],
    });
    const base = "https://cdn.example";
    expect(richTextToHtml(doc, { mediaBaseUrl: base })).toBe(
      generateHTML(doc, richTextExtensions({ mediaBaseUrl: base })),
    );
  });

  const link = (href: string) => ({ type: "link", attrs: { href } });
  const bold = { type: "bold" };
  const italic = { type: "italic" };
  const underline = { type: "underline" };
  const runs = (...list: [string, ...object[]][]) =>
    normalizeRichText({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: list.map(([text, ...marks]) => ({ type: "text", text, marks })),
        },
      ],
    });
  const spanning: [string, ReturnType<typeof runs>, string][] = [
    [
      "a link containing bold text",
      runs(["read ", link("/a")], ["this", link("/a"), bold]),
      '<p><a href="/a">read <strong>this</strong></a></p>',
    ],
    [
      "bold across italic",
      runs(["a ", bold], ["b", bold, italic], [" c", bold]),
      "<p><strong>a <em>b</em> c</strong></p>",
    ],
    [
      "an inner mark that outlives its outer mark",
      runs(["a", bold, italic], ["b", italic], ["c", italic, underline]),
      "<p><strong><em>a</em></strong><em>b<u>c</u></em></p>",
    ],
    [
      "adjacent links to different targets",
      runs(["a", link("/a"), bold], ["b", link("/b"), bold]),
      '<p><a href="/a"><strong>a</strong></a><a href="/b"><strong>b</strong></a></p>',
    ],
  ];
  for (const [name, doc, expected] of spanning) {
    it(`[RTE-020] nests marks across adjacent runs like Tiptap: ${name}`, () => {
      expect(generateHTML(doc, richTextExtensions())).toBe(expected);
      expect(richTextToHtml(doc)).toBe(expected);
    });
  }

  it("[RTE-020] a hard break closes every open mark, like Tiptap", () => {
    const doc = normalizeRichText({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "a", marks: [bold] },
            { type: "hardBreak" },
            { type: "text", text: "b", marks: [bold] },
          ],
        },
      ],
    });
    expect(richTextToHtml(doc)).toBe(generateHTML(doc, richTextExtensions()));
  });
});
