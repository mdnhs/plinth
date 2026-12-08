import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RichTextContent } from "./rich-text-content";

const doc = {
  type: "doc" as const,
  content: [
    {
      type: "heading" as const,
      attrs: { level: 2 as const },
      content: [{ type: "text" as const, text: "Key contributions" }],
    },
    { type: "paragraph" as const, content: [{ type: "text" as const, text: "Body" }] },
  ],
};

/** True when a source file imports the server renderer, statically or dynamically, by any path. */
function importsServerRenderer(file: string, source: string): boolean {
  const specifiers = source.matchAll(
    /(?:\bfrom\s*|\bimport\s*\(?\s*|\brequire\s*\(\s*)["'`]([^"'`\n]+)["'`]/g,
  );
  return [...specifiers].some(([, spec]) => {
    if (/^@tiptap\/(html)(\/|$)/.test(spec!)) return true;
    const target = spec!.startsWith(".")
      ? posix.join(posix.dirname(file), spec!)
      : spec!.replace(/^@\//, "src/");
    return /^src\/shared\/(lib\/rich-text\/render-html|ui\/rich-text-content(\/index|\/rich-text-content)?)(\.tsx?|\.js)?$/.test(
      target,
    );
  });
}

describe("RichTextContent", () => {
  it("[RTE-020] renders the document HTML in a container with the variant typography", () => {
    const { container } = render(<RichTextContent doc={doc} variant="article" />);
    const root = container.querySelector('[data-slot="rich-text"]')!;
    expect(root.getAttribute("data-variant")).toBe("article");
    expect(root.innerHTML).toBe("<h2>Key contributions</h2><p>Body</p>");
    expect(root.className).toContain("[&_h2]:text-heading-h3");
  });

  it("[RTE-020] renders nothing for an empty document", () => {
    const { container } = render(
      <RichTextContent doc={{ type: "doc", content: [{ type: "paragraph" }] }} variant="card" />,
    );
    expect(container.innerHTML).toBe("");
  });

  it("[RTE-021] card uses Body/Small with H4 headings, article Body/Default with H3 headings", () => {
    const card = render(<RichTextContent doc={doc} variant="card" />).container.firstElementChild!;
    expect(card.className).toContain("text-body-small");
    expect(card.className).toContain("[&_h2]:text-heading-h4");
    const article = render(<RichTextContent doc={doc} variant="article" />).container
      .firstElementChild!;
    expect(article.className).toContain("text-body-default");
  });

  it("[PGS-092] the page variant: Body/Default foreground-secondary, blocks 16 apart, H3 headings, breaks anywhere", () => {
    const page = render(<RichTextContent doc={doc} variant="page" />).container.firstElementChild!;
    expect(page.getAttribute("data-variant")).toBe("page");
    const classes = page.className.split(" ");
    for (const name of [
      "gap-space-4",
      "text-body-default",
      "text-foreground-secondary",
      "[overflow-wrap:anywhere]!",
      "[&_h2]:text-heading-h3",
      "[&_h2]:text-foreground",
      "[&_h3]:text-heading-h4",
      "[&_ul]:pl-[22.5px]",
    ])
      expect(classes).toContain(name);
    expect(classes).not.toContain("text-muted-foreground");
    expect(classes).not.toContain("gap-space-3");
  });

  it("[BLG-068] the post variant draws the post frame: blocks 16 apart, paragraphs foreground-secondary", () => {
    const post = render(<RichTextContent doc={doc} variant="post" />).container.firstElementChild!;
    expect(post.getAttribute("data-variant")).toBe("post");
    expect(post.className).toContain("gap-space-4");
    expect(post.className).toContain("text-foreground-secondary");
    expect(post.className).toContain("[&_h2]:text-heading-h3");
  });

  it("[RTE-020] is a server component: no client directive and no editor or React client imports", () => {
    for (const file of ["rich-text-content.tsx", "rich-text-classes.ts", "index.ts"]) {
      const source = readFileSync(`src/shared/ui/rich-text-content/${file}`, "utf8");
      expect(source, file).not.toMatch(/^\s*(\/\/[^\n]*\n\s*)*["']use client["']/);
      expect(source, file).not.toMatch(/@tiptap\/react|rich-text-editor|useState|useEffect/);
    }
  });

  it("[RTE-020] no client module imports the server renderer", () => {
    const files: string[] = [];
    const walk = (dir: string) => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const path = `${dir}/${e.name}`;
        if (e.isDirectory()) walk(path);
        else if (/\.(tsx?|mts)$/.test(e.name) && !/\.test\.tsx?$/.test(e.name)) files.push(path);
      }
    };
    walk("src");
    const client = files.filter((f) =>
      /^(\s*\/\/[^\n]*\n)*\s*["']use client["']/.test(readFileSync(f, "utf8")),
    );
    expect(client.length).toBeGreaterThan(10);
    const offenders = client.filter((f) => importsServerRenderer(f, readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("[RTE-020] the client import guard sees alias, relative and dynamic imports", () => {
    const inLib = "src/shared/lib/rich-text/x.tsx";
    const inUi = "src/shared/ui/rich-text-editor/x.tsx";
    const caught: [string, string][] = [
      [inUi, 'import { a } from "@/shared/lib/rich-text/render-html";'],
      [inUi, 'import { a } from "@/shared/ui/rich-text-content";'],
      [inLib, 'import { richTextToHtml } from "./render-html";'],
      [inLib, 'export * from "./render-html.ts";'],
      [inUi, 'import { a } from "../../lib/rich-text/render-html";'],
      [inUi, 'import { a } from "../rich-text-content/rich-text-content";'],
      [inUi, 'const m = await import("@tiptap/html/server");'],
      [inLib, 'const m = await import(\n  "./render-html"\n);'],
      [inUi, "const m = await import(`../rich-text-content/index`);"],
      [inLib, 'import "./render-html";'],
      [inLib, 'const m = require("./render-html");'],
    ];
    for (const [file, source] of caught) {
      expect(importsServerRenderer(file, source), source).toBe(true);
    }
    const allowed: [string, string][] = [
      [inLib, 'import { a } from "./normalize";'],
      [inUi, 'import { a } from "./render-html";'],
      [inUi, 'const m = await import("./rich-text-editor");'],
      [inUi, 'import { a } from "@/shared/ui/rich-text-content/rich-text-classes";'],
    ];
    for (const [file, source] of allowed) {
      expect(importsServerRenderer(file, source), source).toBe(false);
    }
  });
});
