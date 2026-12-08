import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/styles/typography.css"), "utf8");
const fontsSrc = readFileSync(join(process.cwd(), "src/shared/lib/fonts.ts"), "utf8");

type Row = [name: string, size: number, lh: string, weight: number, ls: string];

const DISPLAY = "var(--font-display)";
const SANS = "var(--font-sans)";
const MONO = "var(--font-mono)";

// Source: docs/figma-design/analysis.md "Typography". Line height "88%" is 0.88, "auto" is normal.
const bricolage: Row[] = [
  ["display-404-desktop", 220, "0.88", 700, "-4.4px"],
  ["display-404-tablet", 200, "0.88", 700, "-4px"],
  ["display-404-mobile", 140, "0.88", 700, "-2.8px"],
  ["display-wordmark-desktop", 169, "0.88", 700, "-3.38px"],
  ["display-wordmark-tablet", 160, "0.88", 700, "-3.2px"],
  ["display-wordmark-mobile", 77, "0.88", 700, "-1.54px"],
  ["display-email-desktop", 58, "normal", 700, "-1.74px"],
  ["display-email-tablet", 44, "normal", 700, "-1.32px"],
  ["display-email-mobile", 26, "normal", 700, "-0.78px"],
  ["display-initials-l", 16, "1", 700, "0"],
  ["display-initials-m", 14, "1", 700, "0"],
  ["display-initials-s", 12, "1", 700, "0"],
  ["heading-h1", 40, "normal", 700, "-0.8px"],
  ["heading-h2", 30, "normal", 700, "0"],
  ["heading-admin-page", 24, "32px", 600, "-0.24px"],
  ["heading-h3", 20, "normal", 600, "0"],
  ["heading-h4", 16, "normal", 600, "0"],
  // Display/Stat (hero proof stats 2019:1869): not in the analysis table, read from the node.
  ["display-stat", 20, "normal", 700, "0"],
];
const manrope: Row[] = [
  ["body-large", 17, "28px", 400, "0"],
  ["body-default", 15, "24px", 400, "0"],
  ["body-small", 14, "22px", 400, "0"],
  ["label-default", 15, "normal", 500, "0"],
  ["label-strong", 14, "normal", 600, "0"],
  ["label-nav", 14, "20px", 500, "0"],
  ["label-small", 13, "normal", 500, "0"],
  ["label-xsmall", 12, "normal", 500, "0"],
  ["label-badge", 12, "16px", 700, "0"],
  ["label-group", 11, "16px", 600, "0.66px"],
  ["label-badge-small", 11, "14px", 700, "0"],
  // Figma label says Regular but the sample renders Medium; see docs/figma-issues.md.
  ["caption", 12, "normal", 500, "0"],
  // Display/Quote mark (the Testimonials card quote mark 125:359, OD-236): Manrope despite the Display name.
  ["display-quote", 44, "30px", 700, "0"],
];
const mono: Row[] = [
  ["mono-input", 20, "normal", 400, "0"],
  ["mono-input-mobile", 16, "normal", 400, "0"],
  ["mono-small", 12, "normal", 400, "0"],
  ["mono-small-strong", 12, "normal", 500, "1.2px"],
  ["mono-eyebrow", 11, "normal", 500, "1.32px"],
  ["mono-xsmall", 11, "normal", 400, "0"],
  // Mono/Micro and Mono/Nano (the public Tech Stack monogram tiles 2019:2429 and 2019:2479): not in the analysis
  // table, read from the nodes.
  ["mono-micro", 9, "normal", 500, "0"],
  ["mono-nano", 7, "normal", 500, "0"],
];

function utility(name: string): Record<string, string> {
  const m = css.match(new RegExp(`@utility text-${name}\\s*\\{([^}]*)\\}`));
  if (!m) throw new Error(`missing @utility text-${name}`);
  const out: Record<string, string> = {};
  for (const d of m[1]!.matchAll(/([a-z-]+):\s*([^;]+);/g))
    out[d[1]!] = d[2]!.replace(/\s+/g, " ").trim();
  return out;
}

describe("[DSN-005] text styles", () => {
  const groups: [string, string, Row[]][] = [
    ["Bricolage Grotesque", DISPLAY, bricolage],
    ["Manrope", SANS, manrope],
    ["Geist Mono", MONO, mono],
  ];
  it("defines 39 styles", () => {
    expect(bricolage.length + manrope.length + mono.length).toBe(39);
    expect(css.match(/@utility text-/g)).toHaveLength(39);
  });
  for (const [label, family, rows] of groups) {
    describe(label, () => {
      it.each(rows)("%s", (name, size, lh, weight, ls) => {
        const d = utility(name);
        expect(d["font-family"]).toBe(family);
        expect(d["font-size"]).toBe(`${size}px`);
        expect(d["line-height"]).toBe(lh);
        expect(d["font-weight"]).toBe(String(weight));
        expect(d["letter-spacing"]).toBe(ls);
        if (family === DISPLAY) expect(d["font-variation-settings"]).toBe('"opsz" 14, "wdth" 100');
        else expect(d["font-variation-settings"]).toBeUndefined();
      });
    });
  }
  it("Label/Group is uppercase", () => {
    expect(utility("label-group")["text-transform"]).toBe("uppercase");
  });
});

describe("[DSN-004] font loading config", () => {
  it("exports the three fonts with variables, swap and variable axes", () => {
    expect(fontsSrc).toMatch(/Bricolage_Grotesque\(/);
    expect(fontsSrc).toMatch(/Manrope\(/);
    expect(fontsSrc).toMatch(/Geist_Mono\(/);
    for (const v of ["--font-display", "--font-sans", "--font-mono"])
      expect(fontsSrc).toContain(`"${v}"`);
    expect(fontsSrc.match(/display:\s*"swap"/g)).toHaveLength(3);
    expect(fontsSrc).toMatch(/axes:\s*\["opsz",\s*"wdth"\]/);
    expect(fontsSrc).toMatch(/export const fonts/);
  });
});
