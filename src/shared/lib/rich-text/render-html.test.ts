import { describe, expect, it } from "vitest";
import { safeMediaBase } from "./media";
import { richTextToHtml } from "./render-html";

const KEY = "uploads/2026/0f8fad5b-d9cb-469f-a165-70867728950e.webp";
const link = (href: string) => ({
  type: "doc",
  content: [
    {
      type: "paragraph",
      content: [{ type: "text", text: "go", marks: [{ type: "link", attrs: { href } }] }],
    },
  ],
});

describe("richTextToHtml", () => {
  it("[RTE-003] external links open in a new tab with noopener noreferrer", () => {
    expect(richTextToHtml(link("https://example.com"))).toBe(
      '<p><a href="https://example.com" target="_blank" rel="noopener noreferrer">go</a></p>',
    );
  });

  it("[RTE-003] internal, fragment and mailto links get no target or rel", () => {
    expect(richTextToHtml(link("/blog/post"))).toBe('<p><a href="/blog/post">go</a></p>');
    expect(richTextToHtml(link("#top"))).toBe('<p><a href="#top">go</a></p>');
    expect(richTextToHtml(link("mailto:me@x.dev"))).toBe('<p><a href="mailto:me@x.dev">go</a></p>');
  });

  it("[RTE-003] a hostile link in stored JSON renders as plain text", () => {
    expect(richTextToHtml(link("javascript:alert(1)"))).toBe("<p>go</p>");
  });

  it("[RTE-020] renders normalized content and escapes text", () => {
    const html = richTextToHtml({
      type: "doc",
      content: [
        {
          type: "heading",
          attrs: { level: 2 },
          content: [{ type: "text", text: "<script>x</script>" }],
        },
        { type: "rawHtml", attrs: { html: "<img src=x onerror=alert(1)>" } },
        {
          type: "paragraph",
          attrs: { onclick: "x()" },
          content: [{ type: "text", text: "a & b" }],
        },
      ],
    });
    expect(html).toBe("<h2>&lt;script&gt;x&lt;/script&gt;</h2><p>a &amp; b</p>");
  });

  it("[RTE-020] renders nothing for an empty document", () => {
    expect(richTextToHtml({ type: "doc", content: [{ type: "paragraph" }] })).toBe("");
    expect(richTextToHtml(undefined)).toBe("");
  });

  it("[RTE-004] images resolve their upload key against the media base URL", () => {
    const value = {
      type: "doc",
      content: [{ type: "image", attrs: { src: KEY, alt: "Team", width: 800, height: 600 } }],
    };
    expect(richTextToHtml(value, { mediaBaseUrl: "https://cdn.example/" })).toBe(
      `<img src="https://cdn.example/${KEY}" alt="Team" width="800" height="600" data-key="${KEY}" loading="lazy" decoding="async">`,
    );
    // Without storage there is no URL to show, so the image is left out.
    expect(richTextToHtml(value)).toBe("");
  });

  it("[RTE-004] a decorative image renders an empty alt", () => {
    const value = {
      type: "doc",
      content: [
        { type: "image", attrs: { src: KEY, alt: "", decorative: true, width: 10, height: 10 } },
      ],
    };
    expect(richTextToHtml(value, { mediaBaseUrl: "https://cdn.example" })).toContain('alt=""');
  });
});

describe("richTextToHtml without a DOM", () => {
  it("[RTE-020] escapes text and attribute values", () => {
    const html = richTextToHtml(
      {
        type: "doc",
        content: [
          {
            type: "paragraph",
            content: [
              { type: "text", text: `<b>"x" & 'y'</b>` },
              {
                type: "text",
                text: "q",
                marks: [{ type: "link", attrs: { href: `https://x.dev/?a="b"&c<d>'e` } }],
              },
            ],
          },
          {
            type: "image",
            attrs: { src: KEY, alt: `"><script>alert(1)</script>`, width: 1, height: 1 },
          },
          {
            type: "codeBlock",
            attrs: { language: "ts" },
            content: [{ type: "text", text: "a < b && c\n</code></pre><script>" }],
          },
        ],
      },
      { mediaBaseUrl: "https://cdn.example" },
    );
    expect(html).toBe(
      "<p>&lt;b&gt;&quot;x&quot; &amp; &#39;y&#39;&lt;/b&gt;" +
        '<a href="https://x.dev/?a=&quot;b&quot;&amp;c&lt;d&gt;&#39;e" target="_blank" rel="noopener noreferrer">q</a></p>' +
        `<img src="https://cdn.example/${KEY}" alt="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;" width="1" height="1" data-key="${KEY}" loading="lazy" decoding="async">` +
        '<pre><code class="language-ts">a &lt; b &amp;&amp; c\n&lt;/code&gt;&lt;/pre&gt;&lt;script&gt;</code></pre>',
    );
  });

  it("[RTE-020] renders every node and mark of the set", () => {
    const html = richTextToHtml({
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 3 }, content: [{ type: "text", text: "h" }] },
        {
          type: "paragraph",
          content: [
            { type: "text", text: "a", marks: [{ type: "bold" }, { type: "italic" }] },
            { type: "hardBreak" },
            { type: "text", text: "u", marks: [{ type: "underline" }] },
            { type: "text", text: "c", marks: [{ type: "code" }] },
          ],
        },
        {
          type: "orderedList",
          attrs: { start: 3 },
          content: [
            {
              type: "listItem",
              content: [{ type: "paragraph", content: [{ type: "text", text: "i" }] }],
            },
          ],
        },
        {
          type: "bulletList",
          content: [{ type: "listItem", content: [{ type: "paragraph" }] }],
        },
        {
          type: "blockquote",
          content: [{ type: "paragraph", content: [{ type: "text", text: "q" }] }],
        },
        { type: "codeBlock", attrs: { language: null }, content: [{ type: "text", text: "x" }] },
      ],
    });
    expect(html).toBe(
      "<h3>h</h3><p><strong><em>a</em></strong><br><u>u</u><code>c</code></p>" +
        '<ol start="3"><li><p>i</p></li></ol><ul><li><p></p></li></ul>' +
        "<blockquote><p>q</p></blockquote><pre><code>x</code></pre>",
    );
  });

  it("[RTE-004] images need an https (or same-site path) media base URL", () => {
    const value = {
      type: "doc",
      content: [{ type: "image", attrs: { src: KEY, alt: "A", width: 1, height: 1 } }],
    };
    for (const base of [
      "http://cdn.example",
      "javascript:alert(1)//",
      "//cdn.example",
      "/\\evil",
      "https:evil.com",
      "https:/evil.com",
      "https:///evil.com",
      "https:\\\\evil.com",
      "https://cdn.example/?v=1",
      "https://cdn.example?",
      "https://cdn.example/#x",
      "https://cdn.example#",
      "https://",
      "data:x",
    ]) {
      expect(richTextToHtml(value, { mediaBaseUrl: base }), base).toBe("");
    }
    expect(richTextToHtml(value, { mediaBaseUrl: "/media" })).toContain(`src="/media/${KEY}"`);
  });

  it("[RTE-004] an https media base is used in its normalized form", () => {
    expect(safeMediaBase(" HTTPS://CDN.Example:443/a/../media// ")).toBe(
      "https://cdn.example/media",
    );
    expect(safeMediaBase("https://cdn.example/")).toBe("https://cdn.example");
    expect(safeMediaBase('https://cdn.example/a"b')).toBe("https://cdn.example/a%22b");
  });

  it("[RTE-020] repeated rendering keeps the heap bounded (no DOM per call)", async () => {
    const v8 = await import("node:v8");
    const vm = await import("node:vm");
    v8.setFlagsFromString("--expose-gc");
    const gc = vm.runInNewContext("gc") as () => void;
    const value = {
      type: "doc",
      content: Array.from({ length: 20 }, (_, i) => ({
        type: "paragraph",
        content: [{ type: "text", text: `Paragraph ${i} `.repeat(20), marks: [{ type: "bold" }] }],
      })),
    };
    for (let i = 0; i < 50; i += 1) richTextToHtml(value);
    gc();
    const before = process.memoryUsage().heapUsed;
    for (let i = 0; i < 1000; i += 1) richTextToHtml(value);
    gc();
    const grown = process.memoryUsage().heapUsed - before;
    expect(grown).toBeLessThan(20 * 1024 * 1024);
  });
});
