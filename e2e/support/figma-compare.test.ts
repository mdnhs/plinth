import { describe, expect, it } from "vitest";
import {
  compareFigma,
  hexToRgba,
  parseCssColor,
  resolveToken,
  type FigmaExpected,
  type Measured,
} from "./figma-compare";
import { figmaData } from "./figma-data";

const data = figmaData();
const light = { mode: "light", accent: "green" } as const;
const dark = { mode: "dark", accent: "green" } as const;

/** A primary button as Chrome reports it in Light mode. */
const button: Measured = {
  width: 98,
  height: 38,
  padding: ["10px", "16px", "10px", "16px"],
  display: "flex",
  flexDirection: "row",
  rowGap: "normal",
  columnGap: "8px",
  radius: ["8px", "8px", "8px", "8px"],
  borderWidth: ["0px", "0px", "0px", "0px"],
  borderColor: ["rgb(9, 9, 11)", "rgb(9, 9, 11)", "rgb(9, 9, 11)", "rgb(9, 9, 11)"],
  background: "rgb(24, 24, 27)",
  color: "rgb(250, 250, 250)",
  fontFamily: 'Manrope, "Manrope Fallback"',
  fontSize: "13px",
  lineHeight: "normal",
  fontWeight: "500",
  letterSpacing: "normal",
  boxShadow: "none",
  opacity: "1",
};

const spec: FigmaExpected = {
  width: 98,
  height: 38,
  padding: [10, 16, 10, 16],
  gap: 8,
  radius: 8,
  background: "primary",
  color: "primary-foreground",
  font: "label-small",
  opacity: 1,
};

describe("compareFigma", () => {
  it("[DSN-009] a measurement equal to the Figma values passes", () => {
    expect(compareFigma(button, spec, light, data)).toEqual([]);
  });

  it("[DSN-009] a wrong width fails and names the property", () => {
    const problems = compareFigma({ ...button, width: 100 }, spec, light, data);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/width/);
  });

  it("[DSN-009] width and height allow ±0.5px for subpixel layout", () => {
    expect(compareFigma({ ...button, width: 98.4, height: 37.6 }, spec, light, data)).toEqual([]);
    expect(compareFigma({ ...button, width: 98.6 }, spec, light, data)).toHaveLength(1);
  });

  it("[DSN-009] the token is resolved for the requested theme: Light colors fail in Dark", () => {
    // primary is #18181b in Light and #fafafa in Dark.
    const problems = compareFigma(button, spec, dark, data);
    expect(problems.some((p) => p.startsWith("background"))).toBe(true);
    expect(problems.some((p) => p.startsWith("color"))).toBe(true);
    const darkButton = { ...button, background: "rgb(250, 250, 250)", color: "rgb(24, 24, 27)" };
    expect(compareFigma(darkButton, spec, dark, data)).toEqual([]);
  });

  it("[DSN-009] padding, gap, radius, border, font, shadow and opacity are each checked", () => {
    const bad: Measured = {
      ...button,
      padding: ["10px", "16px", "10px", "12px"],
      columnGap: "6px",
      radius: ["8px", "8px", "8px", "6px"],
      fontSize: "14px",
      boxShadow: "rgba(0, 0, 0, 0.08) 0px 1px 2px 0px",
      opacity: "0.5",
    };
    const problems = compareFigma(
      bad,
      { ...spec, border: { width: 1, color: "border" }, shadow: "sm" },
      light,
      data,
    );
    for (const key of ["padding", "gap", "radius", "border", "font", "shadow", "opacity"])
      expect(
        problems.some((p) => p.startsWith(key)),
        key,
      ).toBe(true);
  });

  it("[DSN-009] Tailwind's empty shadow layers are ignored", () => {
    const empty = "rgba(0, 0, 0, 0) 0px 0px 0px 0px";
    const shadow = `${empty}, ${empty}, ${empty}, ${empty}, rgba(0, 0, 0, 0.08) 0px 1px 2px 0px`;
    expect(
      compareFigma({ ...button, boxShadow: shadow }, { shadow: "xs", radius: 8 }, light, data),
    ).toEqual([]);
  });

  it("[DSN-009] a column flex container reads its gap from row-gap", () => {
    const column = { ...button, flexDirection: "column", rowGap: "6px", columnGap: "normal" };
    expect(compareFigma(column, { gap: 6, radius: 8 }, light, data)).toEqual([]);
  });

  it("[DSN-009] transparent background is rgba(0, 0, 0, 0)", () => {
    const ghost = { ...button, background: "rgba(0, 0, 0, 0)" };
    expect(compareFigma(ghost, { background: "transparent", radius: 8 }, light, data)).toEqual([]);
    expect(
      compareFigma(button, { background: "transparent", radius: 8 }, light, data),
    ).toHaveLength(1);
  });

  it("[DSN-009] a rounded element without a Figma radius fails loudly", () => {
    const problems = compareFigma(button, { width: 98 }, light, data);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/^radius: .*no radius/);
    const square = { ...button, radius: ["0px", "0px", "0px", "0px"] as Measured["radius"] };
    expect(compareFigma(square, { width: 98 }, light, data)).toEqual([]);
  });

  it("[DSN-009] an unknown accent is rejected", () => {
    expect(() => compareFigma(button, spec, { mode: "light", accent: "teal" }, data)).toThrow(
      /accent/,
    );
  });
});

describe("per-corner radius and per-side border (sheets)", () => {
  const sheet: Measured = {
    ...button,
    radius: ["28px", "28px", "0px", "0px"],
    borderWidth: ["0px", "0px", "0px", "1px"],
    borderColor: ["rgb(9, 9, 11)", "rgb(9, 9, 11)", "rgb(9, 9, 11)", "rgb(228, 228, 231)"],
  };

  it("[DSN-009] radius may list the four corners (top-left, top-right, bottom-right, bottom-left)", () => {
    expect(compareFigma(sheet, { radius: [28, 28, 0, 0] }, light, data)).toEqual([]);
    expect(compareFigma(sheet, { radius: [28, 28, 28, 28] }, light, data).join()).toMatch(
      /^radius/,
    );
    expect(compareFigma(sheet, { radius: 28 }, light, data).join()).toMatch(/^radius/);
  });

  it("[DSN-009] border width may list the four sides; only drawn sides need the colour", () => {
    expect(
      compareFigma(
        sheet,
        { radius: [28, 28, 0, 0], border: { width: [0, 0, 0, 1], color: "border" } },
        light,
        data,
      ),
    ).toEqual([]);
    expect(
      compareFigma(
        sheet,
        { radius: [28, 28, 0, 0], border: { width: [1, 0, 0, 1], color: "border" } },
        light,
        data,
      ).join(),
    ).toMatch(/^border width/);
    const wrong = {
      ...sheet,
      borderColor: [...sheet.borderColor.slice(0, 3), "rgb(9, 9, 11)"] as Measured["borderColor"],
    };
    expect(
      compareFigma(
        wrong,
        { radius: [28, 28, 0, 0], border: { width: [0, 0, 0, 1], color: "border" } },
        light,
        data,
      ).join(),
    ).toMatch(/^border color/);
  });
});

describe("pinned line height", () => {
  it("[DSN-009] lineHeight replaces the text style's line-height check (Figma rounds auto line heights to whole px)", () => {
    const tag = { ...button, fontSize: "12px", lineHeight: "16px" };
    const xs: FigmaExpected = { font: "label-xsmall", radius: 8 };
    expect(compareFigma(tag, xs, light, data).join()).toMatch(/line-height/);
    expect(compareFigma(tag, { ...xs, lineHeight: 16 }, light, data)).toEqual([]);
    expect(
      compareFigma({ ...tag, lineHeight: "17px" }, { ...xs, lineHeight: 16 }, light, data).join(),
    ).toMatch(/line-height/);
  });
});

describe("token and color helpers", () => {
  it("[DSN-009] hexToRgba converts 3, 6 and 8 digit hex", () => {
    expect(hexToRgba("#18181b")).toEqual([24, 24, 27, 1]);
    expect(hexToRgba("#FFF")).toEqual([255, 255, 255, 1]);
    expect(hexToRgba("#00000080")).toEqual([0, 0, 0, 128 / 255]);
    expect(() => hexToRgba("red")).toThrow();
  });

  it("[DSN-009] parseCssColor reads rgb, rgba and color(srgb)", () => {
    expect(parseCssColor("rgb(24, 24, 27)")).toEqual([24, 24, 27, 1]);
    expect(parseCssColor("rgba(0, 0, 0, 0.3)")).toEqual([0, 0, 0, 0.3]);
    expect(parseCssColor("color(srgb 1 0.5 0 / 0.5)")).toEqual([255, 127.5, 0, 0.5]);
    expect(() => parseCssColor("oklch(0.5 0.1 120)")).toThrow(/oklch/);
  });

  it("[DSN-009] accent-following tokens resolve through the accent ramp", () => {
    expect(resolveToken("brand", { mode: "light", accent: "green" }, data)).toBe("#22c55e");
    expect(resolveToken("brand", { mode: "light", accent: "violet" }, data)).toBe(
      data.accent.violet!["500"],
    );
    expect(resolveToken("brand-subtle", { mode: "dark", accent: "blue" }, data)).toBe(
      data.accent.blue!["950"],
    );
    // An OPEN Dark value inherits Light.
    expect(resolveToken("overlay", dark, data)).toBe("#18181b");
    expect(resolveToken("primary", dark, data)).toBe("#fafafa");
  });
});
