// Figma Admin v2 — Settings `99:3409` (General card `99:3570`), read with the hosted Figma MCP (2026-12-05).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const settingsFigma = {
  card: {
    width: 872,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Header 99:3571: 870x70, padding 16/24, gap 2, bottom stroke; H4 title, Caption description.
  header: {
    width: 870,
    height: 70,
    padding: [16, 24, 16, 24],
    gap: 2,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  description: {
    height: 16,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Body 99:3574: padding 20/24/24, gap 20.
  body: { width: 870, padding: [20, 24, 24, 24], gap: 20, radius: 0 },
  // Footer 105:4610: 870x63, `surface-subtle`, top stroke, padding 12/24.
  footer: {
    width: 870,
    height: 63,
    padding: [12, 24, 12, 24],
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "surface-subtle",
  },
} satisfies ComponentFigma;

// Figma Admin v2 — SEO `2088:16351`: every card header (e.g. Defaults `2089:16767`) 70 high, padding 16/24, gap 2.
export const seoCardFigma = {
  card: { radius: 14, border: { width: 1, color: "border" }, background: "card", shadow: "sm" },
  header: {
    height: 70,
    padding: [16, 24, 16, 24],
    gap: 2,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  description: {
    height: 16,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  footer: {
    height: 63,
    padding: [12, 24, 12, 24],
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "surface-subtle",
  },
} satisfies ComponentFigma;
