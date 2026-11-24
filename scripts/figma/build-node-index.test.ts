import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { renderNodeIndex } from "./build-node-index.mjs";

const xml = readFileSync(new URL("./__fixtures__/page.xml", import.meta.url), "utf8");

describe("renderNodeIndex", () => {
  const result = renderNodeIndex(xml);

  it("[TOOL-010] lists frames, sections, components and instances with id, name and size, and omits leaves", () => {
    expect(result.lines).toEqual([
      "- F `1:2` Hero & Intro — 100×50",
      "  - I `1:4` Button — 10×5",
      "  - F `1:7` Inner — 40×20",
      "- C `1:5` Card — 20×30",
      "- S `1:9` Group — 300×200",
    ]);
  });

  it("[TOOL-011] indentation follows nesting depth", () => {
    expect(result.lines.find((l) => l.includes("Inner"))?.startsWith("  - ")).toBe(true);
    expect(result.lines.find((l) => l.includes("Card"))?.startsWith("- ")).toBe(true);
  });

  it("[TOOL-012] count equals the number of listed lines", () => {
    expect(result.count).toBe(result.lines.length);
    expect(result.count).toBe(5);
  });

  it("[TOOL-013] page id and name are read from the canvas with entities decoded", () => {
    expect(result.pageId).toBe("1:1");
    expect(result.pageName).toBe("Page A & B");
  });
});
