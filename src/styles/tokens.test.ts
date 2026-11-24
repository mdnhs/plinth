import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const root = process.cwd();
const json = JSON.parse(readFileSync(join(root, "docs/figma-design/tokens.json"), "utf8")) as {
  semantic: Record<string, { light: string; dark: string }>;
  accent: Record<string, Record<string, string>>;
};
const css = readFileSync(join(root, "src/styles/tokens.css"), "utf8");
const extraMd = readFileSync(join(root, "docs/figma-design/tokens-extra.md"), "utf8");

/** Declarations of the first rule whose selector list contains `selector` (or equals it when `exact`). */
function block(selector: string, exact = false): Record<string, string> {
  for (const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selectors = m[1]!.split(",").map((s) => s.trim());
    if (exact ? selectors.length !== 1 || selectors[0] !== selector : !selectors.includes(selector))
      continue;
    const out: Record<string, string> = {};
    for (const d of m[2]!.matchAll(/--([a-z0-9-]+):\s*([^;]+);/g)) out[d[1]!] = d[2]!.trim();
    return out;
  }
  throw new Error(`no rule for ${selector}`);
}

/** Resolves `var(--x)` references inside one block, falling back to the green ramp. */
function resolve(decls: Record<string, string>, name: string, ramp: Record<string, string>) {
  const v = decls[name];
  const ref = v?.match(/^var\(--accent-(\d+)\)$/);
  return ref ? ramp[ref[1]!] : v;
}

const extra = [
  ...extraMd.matchAll(
    /^\|\s*([a-z][a-z0-9-]*)\s*\|\s*`(#[0-9a-f]{6})`\s*\|\s*(`#[0-9a-f]{6}`|OPEN)\s*\|/gim,
  ),
].map((m) => ({
  name: m[1]!,
  light: m[2]!,
  dark: m[3] === "OPEN" ? null : m[3]!.replaceAll("`", ""),
}));

describe("design tokens", () => {
  const light = block(":root", true);
  const dark = block(".dark", true);
  const green = json.accent.green!;

  it("[DSN-001] defines every semantic token for Light in :root and Dark in .dark", () => {
    expect(Object.keys(json.semantic)).toHaveLength(30);
    for (const [name, v] of Object.entries(json.semantic)) {
      expect(resolve(light, name, green), `${name} light`).toBe(v.light);
      expect(resolve(dark, name, green), `${name} dark`).toBe(v.dark);
    }
  });

  for (const [ramp, steps] of Object.entries(json.accent)) {
    it(`[DSN-002] accent ramp ${ramp} defines --accent-50..950`, () => {
      const decls = block(`[data-accent="${ramp}"]`);
      for (const [step, hex] of Object.entries(steps)) expect(decls[`accent-${step}`]).toBe(hex);
      expect(Object.keys(decls)).toHaveLength(11);
    });

    it(`[DSN-002] brand and ring follow the ${ramp} ramp (500 / 600 light, 500 dark)`, () => {
      const steps500 = steps["500"];
      expect(light.brand).toBe("var(--accent-500)");
      expect(light.ring).toBe("var(--accent-600)");
      expect(dark.brand).toBe("var(--accent-500)");
      expect(dark.ring).toBe("var(--accent-500)");
      expect(block(`[data-accent="${ramp}"]`)["accent-500"]).toBe(steps500);
    });
  }

  it("[DSN-002] success stays green when the accent changes", () => {
    expect(light.success).toBe("#22c55e");
    expect(dark.success).toBe("#22c55e");
  });

  it("[DSN-003] defines every extra token with Light and Dark", () => {
    expect(extra.length).toBeGreaterThanOrEqual(11);
    for (const t of extra.filter((e) => e.dark !== null)) {
      expect(resolve(light, t.name, green), `${t.name} light`).toBe(t.light);
      expect(resolve(dark, t.name, green), `${t.name} dark`).toBe(t.dark);
    }
  });

  it("[DSN-003] OPEN Dark tokens inherit Light until the Dark value is supplied", () => {
    const open = extra.filter((e) => e.dark === null).map((e) => e.name);
    expect(open.sort()).toEqual(
      [
        "chart-heat-0",
        "destructive-disabled",
        "destructive-muted",
        "destructive-strong",
        "overlay",
        "warning-border",
      ].sort(),
    );
    for (const name of open) {
      const t = extra.find((e) => e.name === name)!;
      expect(resolve(light, name, green), `${name} declared in :root with Light`).toBe(t.light);
      expect(dark[name], `${name} absent from .dark`).toBeUndefined();
    }
  });

  it("[DSN-003] maps tokens to Tailwind theme colors", () => {
    expect(css).toContain("--color-brand: var(--brand);");
    expect(css).toContain("--color-accent-500: var(--accent-500);");
    expect(css).toContain("--color-border-strong: var(--border-strong);");
  });
});
