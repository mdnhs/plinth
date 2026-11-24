import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/styles/scales.css"), "utf8");
const globals = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");

const decl = (name: string) => {
  const m = css.match(new RegExp(`${name}:\\s*([^;]+);`));
  return m?.[1]?.trim().replace(/\s+/g, " ");
};

// Source: docs/figma-design/analysis.md "Spacing", "Radius", "Elevation".
const spacing: [string, number][] = [
  ["0-5", 2],
  ["1", 4],
  ["1-5", 6],
  ["2", 8],
  ["2-5", 10],
  ["3", 12],
  ["3-5", 14],
  ["4", 16],
  ["5", 20],
  ["6", 24],
  ["7", 28],
  ["8", 32],
  ["10", 40],
  ["12", 48],
  ["14", 56],
  ["16", 64],
  ["20", 80],
];
const radius: [string, string][] = [
  ["xs", "4px"],
  ["sm", "6px"],
  ["md", "8px"],
  ["lg", "10px"],
  ["xl", "14px"],
  ["2xl", "16px"],
  ["3xl", "28px"],
  ["full", "9999px"],
];
const shadows: [string, string][] = [
  ["xs", "0 1px 2px 0 rgba(0, 0, 0, 0.08)"],
  ["sm", "0 8px 24px -8px rgba(0, 0, 0, 0.05)"],
  ["md", "0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 8px 24px -4px rgba(0, 0, 0, 0.08)"],
  ["lg", "0 24px 48px -12px rgba(0, 0, 0, 0.16)"],
  ["sheet", "-8px 0 40px 0 rgba(0, 0, 0, 0.18)"],
  ["top", "0 -4px 16px 0 rgba(0, 0, 0, 0.06)"],
];

describe("scales.css", () => {
  it.each(spacing)("[DSN-006] --spacing-space-%s is %ipx", (k, px) => {
    expect(decl(`--spacing-space-${k}`)).toBe(`${px}px`);
  });
  it.each(radius)("[DSN-006] --radius-%s is %s", (k, v) => {
    expect(decl(`--radius-${k}`)).toBe(v);
  });
  it.each(shadows)("[DSN-006] --shadow-%s matches Figma", (k, v) => {
    expect(decl(`--shadow-${k}`)).toBe(v);
  });
  it("[DSN-006] ring-focus follows the accent at 0.3 alpha with a ring border", () => {
    const block = css.match(/@utility ring-focus \{([^}]*)\}/)?.[1] ?? "";
    expect(block).toContain(
      "box-shadow: 0 0 0 3px color-mix(in srgb, var(--brand) 30%, transparent)",
    );
    expect(block).toContain("border-color: var(--ring)");
    expect(block).toContain("border-width: 1px");
    expect(block).toContain("border-style: solid");
  });
  it("[DSN-006] ring-focus-error is fixed red at 0.2 alpha with a destructive border", () => {
    const block = css.match(/@utility ring-focus-error \{([^}]*)\}/)?.[1] ?? "";
    expect(block).toContain("box-shadow: 0 0 0 3px rgba(220, 38, 38, 0.2)");
    expect(block).toContain("border-color: var(--destructive)");
    expect(block).toContain("border-width: 1px");
    expect(block).toContain("border-style: solid");
  });
  it("[DSN-006] globals imports scales and no longer redefines Figma radii", () => {
    expect(globals).toContain('@import "../styles/scales.css"');
    for (const k of ["sm", "md", "lg", "xl", "2xl", "3xl"]) {
      expect(globals).not.toMatch(new RegExp(`--radius-${k}:`));
    }
  });
});
