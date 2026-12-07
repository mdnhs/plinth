import { describe, expect, it } from "vitest";
import {
  countLabel,
  missingLogos,
  missingLogosLine,
  monogramFor,
  monogramSize,
} from "../lib/format";

describe("tech stack display formatting", () => {
  it("[TEC-011] the stored monogram wins, trimmed", () => {
    expect(monogramFor({ name: "REST APIs", monogram: " { } " })).toBe("{ }");
    expect(monogramFor({ name: "Redux", monogram: "Rx" })).toBe("Rx");
  });

  it("[TEC-011] an empty monogram is derived from the first grapheme of the first word for a one-word name", () => {
    expect(monogramFor({ name: "Next.js", monogram: "" })).toBe("N");
    expect(monogramFor({ name: "  zustand ", monogram: "  " })).toBe("Z");
  });

  it("[TEC-011] an empty monogram is derived from the first graphemes of the first two words", () => {
    expect(monogramFor({ name: "Tailwind CSS", monogram: "" })).toBe("TC");
    expect(monogramFor({ name: "VS Code Insiders", monogram: "" })).toBe("VC");
  });

  it("[TEC-011] only Latin letters are upper-cased; a Bengali or CJK grapheme is kept whole", () => {
    expect(monogramFor({ name: "shadcn/ui", monogram: "" })).toBe("S");
    expect(monogramFor({ name: "élan vital", monogram: "" })).toBe("ÉV");
    // "বাং" is a consonant, a vowel sign and an anusvara: one grapheme of three code points, kept whole.
    expect(monogramFor({ name: "বাংলা ভাষা", monogram: "" })).toBe("বাংভা");
    expect(monogramFor({ name: "日本 語", monogram: "" })).toBe("日語");
    expect(monogramFor({ name: "ελληνικά", monogram: "" })).toBe("ε");
  });

  it("[TEC-011] the monogram size is micro up to two graphemes and nano for three", () => {
    expect(monogramSize("N")).toBe("micro");
    expect(monogramSize("Rx")).toBe("micro");
    expect(monogramSize("বাংভা")).toBe("micro");
    expect(monogramSize("{ }")).toBe("nano");
  });

  it("[TEC-011] missing logos are the visible technologies without a logo in display order", () => {
    const groups = [
      {
        position: 1,
        technologies: [
          { name: "Figma", visible: true, position: 0, logoKey: null },
          { name: "Hidden", visible: false, position: 1, logoKey: null },
        ],
      },
      {
        position: 0,
        technologies: [
          { name: "React", visible: true, position: 1, logoKey: "uploads/x-w256.webp" },
          { name: "Next.js", visible: true, position: 0, logoKey: null },
        ],
      },
    ];
    expect(missingLogos(groups).map((t) => t.name)).toEqual(["Next.js", "Figma"]);
  });

  it("[TEC-011] the missing-logo line joins one, three and five names", () => {
    expect(missingLogosLine([])).toBe("");
    expect(missingLogosLine(["Next.js"])).toBe("Next.js");
    expect(missingLogosLine(["Next.js", "Node.js"])).toBe("Next.js and Node.js");
    expect(missingLogosLine(["Next.js", "Node.js", "PostgreSQL"])).toBe(
      "Next.js, Node.js and PostgreSQL",
    );
    expect(missingLogosLine(["Next.js", "Node.js", "PostgreSQL", "GraphQL", "MCP"])).toBe(
      "Next.js, Node.js, PostgreSQL and 2 more",
    );
  });

  it("[TEC-011] counts read 1 item / N items and 1 tool / N tools", () => {
    expect(countLabel(1, "item")).toBe("1 item");
    expect(countLabel(0, "item")).toBe("0 items");
    expect(countLabel(5, "item")).toBe("5 items");
    expect(countLabel(1, "tool")).toBe("1 tool");
    expect(countLabel(14, "tool")).toBe("14 tools");
  });
});
