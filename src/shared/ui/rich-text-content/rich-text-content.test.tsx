import { readdirSync, readFileSync } from "node:fs";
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
    const offenders = client.filter((f) =>
      /from\s+["'][^"']*(rich-text\/render-html|ui\/rich-text-content(\/index|\/rich-text-content)?|@tiptap\/html)["']/.test(
        readFileSync(f, "utf8"),
      ),
    );
    expect(offenders).toEqual([]);
  });
});
