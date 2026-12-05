import { describe, expect, it } from "vitest";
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
