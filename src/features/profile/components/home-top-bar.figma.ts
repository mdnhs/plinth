// Figma Row / Navbar of the home frames: 1920 `54:3704`, 1440 `2019:914`, 768 `65:2575`, 390 `65:679`.
// Read with the hosted Figma MCP (2026-12-05). `at` offsets are from the navbar row's top-left corner.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const shared = {
  row: { height: 69, radius: 0, border: { width: [0, 0, 1, 0], color: "border" } },
  brand: { height: 32, gap: 10, radius: 0 },
  avatar: { width: 32, height: 32, radius: 9999 },
  name: { height: 19, font: "heading-h4", color: "foreground", lineHeight: 19, radius: 0 },
  actions: { height: 40, gap: 8, radius: 0 },
  resume: {
    width: 108,
    height: 40,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
    font: "label-small",
  },
  contact: {
    width: 128,
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  icon: { width: 16, height: 16, radius: 0 },
} satisfies ComponentFigma;

/** 1440 and 1920: the 896 column with 1px `border` sides, padding 14/24. */
export const homeTopBarFigmaDesktop = {
  ...shared,
  inner: {
    width: 896,
    height: 68,
    radius: 0,
    background: "background",
    border: { width: [0, 1, 0, 1], color: "border" },
  },
  navbar: { width: 894, height: 68, padding: [14, 24, 14, 24], radius: 0 },
} satisfies ComponentFigma;

export const homeTopBarFigma768 = {
  ...shared,
  inner: { width: 768, height: 68, radius: 0, background: "background" },
  navbar: { width: 768, height: 68, padding: [14, 32, 14, 32], radius: 0 },
} satisfies ComponentFigma;

export const homeTopBarFigma390 = {
  ...shared,
  inner: { width: 390, height: 68, radius: 0, background: "background" },
  navbar: { width: 390, height: 68, padding: [14, 20, 14, 20], radius: 0 },
  menu: {
    width: 40,
    height: 40,
    radius: 9999,
    border: { width: 1, color: "border" },
    background: "background",
    color: "foreground",
  },
  menuIcon: { width: 20, height: 20, radius: 0 },
} satisfies ComponentFigma;

/** Offsets in the navbar row (Figma Brand and Nav actions x / y). */
export const homeTopBarOffsets = {
  desktop: { brand: { x: 24, y: 18 }, actions: { x: 626, y: 14 } },
  tablet: { brand: { x: 32, y: 18 }, actions: { x: 492, y: 14 } },
  mobile: { brand: { x: 20, y: 18 }, actions: { x: 194, y: 14 } },
} as const;
