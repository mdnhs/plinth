import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { JsonLd, jsonLd } from "../server/json-ld";

describe("jsonLd", () => {
  const hostile = {
    "@context": "https://schema.org",
    "@type": "Person",
    name: "</script><script>alert(1)</script>",
    description: "a < b && c > d <!-- x --> \u2028line\u2029para",
    nested: { list: ["</SCRIPT >", "<![CDATA["] },
  };

  it("[SEO-006] escapes <, >, & and U+2028/2029 so content cannot leave the script tag", () => {
    const out = jsonLd(hostile);
    expect(out).not.toMatch(/[<>&\u2028\u2029]/);
    expect(out).not.toMatch(/<\/script/i);
    expect(out).toContain("\\u003c/script\\u003e");
  });

  it("[SEO-006] the escaped text parses back to exactly the original data", () => {
    expect(JSON.parse(jsonLd(hostile))).toEqual(hostile);
  });

  it("[SEO-006] stays inert inside a script tag parsed as HTML", () => {
    const doc = new DOMParser().parseFromString(
      `<!doctype html><head><script type="application/ld+json">${jsonLd(hostile)}</script></head>`,
      "text/html",
    );
    const scripts = doc.querySelectorAll("script");
    expect(scripts).toHaveLength(1);
    expect(JSON.parse(scripts[0]!.textContent ?? "")).toEqual(hostile);
  });

  it("[SEO-006] <JsonLd> renders one application/ld+json script with the escaped text", () => {
    const html = renderToStaticMarkup(<JsonLd data={hostile} />);
    expect(html).toBe(`<script type="application/ld+json">${jsonLd(hostile)}</script>`);
  });
});
