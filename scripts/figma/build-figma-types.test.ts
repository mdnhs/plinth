import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  loadFigmaSource,
  parseShadows,
  parseTextStyles,
  renderFigmaTypes,
} from "./build-figma-types.mjs";

const root = process.cwd();
const source = loadFigmaSource(root);

describe("figma source for ComponentFigma", () => {
  it("[TOOL-014] TokenName covers the 30 semantic tokens plus the extra set (Task 8 added 3, Messages added tint-blue)", () => {
    const names = Object.keys(source.tokens);
    expect(names).toContain("primary");
    expect(names).toContain("muted-foreground");
    expect(names).toContain("overlay");
    expect(names).toContain("accent");
    expect(names).toContain("tint-blue");
    expect(names).toHaveLength(30 + 15);
    // OPEN Dark values stay null (they inherit Light, as tokens.css does).
    expect(source.tokens.overlay).toEqual({ light: "#18181b", dark: null });
  });

  it("[TOOL-015] the 38 text styles parse with family, size, line-height, weight and letter-spacing", () => {
    expect(Object.keys(source.textStyles)).toHaveLength(38);
    expect(source.textStyles["label-small"]).toEqual({
      family: "Manrope",
      size: 13,
      lineHeight: "normal",
      weight: 500,
      letterSpacing: 0,
    });
    expect(source.textStyles["display-404-desktop"]).toMatchObject({
      family: "Bricolage Grotesque",
      lineHeight: 0.88,
      letterSpacing: -4.4,
    });
    expect(source.textStyles["heading-admin-page"]?.lineHeight).toBe("32px");
    expect(source.textStyles["mono-eyebrow"]?.family).toBe("Geist Mono");
  });

  it("[TOOL-016] shadows parse into the computed-style form", () => {
    expect(Object.keys(source.shadows)).toEqual(["xs", "sm", "md", "lg", "sheet", "top"]);
    expect(source.shadows.md).toBe(
      "rgba(0, 0, 0, 0.04) 0px 1px 3px 0px, rgba(0, 0, 0, 0.08) 0px 8px 24px -4px",
    );
    expect(source.shadows.sheet).toBe("rgba(0, 0, 0, 0.18) -8px 0px 40px 0px");
  });

  it("[TOOL-017] parsers reject malformed input instead of guessing", () => {
    expect(() => parseTextStyles("@utility text-x { font-size: 1rem; }")).toThrow(/text-x/);
    expect(() => parseShadows("--shadow-x: 0 1px blue;")).toThrow(/shadow-x/);
  });

  it("[TOOL-018] src/shared/lib/figma-types.ts is up to date (run node scripts/figma/build-figma-types.mjs)", () => {
    const committed = readFileSync(join(root, "src/shared/lib/figma-types.ts"), "utf8");
    expect(committed).toBe(renderFigmaTypes(source));
  });
});
