// Figma Project Card `32:115`, read with hosted get_design_context + get_metadata (2026-11-25).
// Default 32:40 / Hover 32:65 / Dimmed 32:90: 408x450, bg card, 1px border, radius xl (14), padding 8/8/16,
// gap 14. Hover: border ring, drop shadow (Shadow/md), wave picture, filled arrow. Dimmed: media opacity 45%.
// Media 390x248 radius lg bg muted; Screenshot 336x196 radius md, 1px border, Shadow/md; Body gap 10, px 10;
// Impact pill 153x24 (padding 3/10/3/8, gap 6, bg brand-subtle, full radius); tags 26 high, padding 4/10,
// border, full radius, Label/XSmall; Open button 36x36 full radius, border, bg background (Hover: primary).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const root: ComponentFigma[string] = {
  width: 408,
  height: 450,
  padding: [8, 8, 16, 8],
  gap: 14,
  radius: 14,
  background: "card",
};

export const projectCardFigma = {
  default: { ...root, border: { width: 1, color: "border" } },
  hover: { ...root, border: { width: 1, color: "ring" }, shadow: "md" },
  dimmed: { ...root, border: { width: 1, color: "border" } },
  media: { width: 390, height: 248, radius: 10, background: "muted" },
  mediaDimmed: { width: 390, height: 248, radius: 10, background: "muted", opacity: 0.45 },
  screenshot: {
    width: 336,
    height: 196,
    radius: 8,
    border: { width: 1, color: "border" },
    shadow: "md",
  },
  screenshotMissing: {
    width: 336,
    height: 196,
    radius: 8,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "md",
  },
  meta: { color: "muted-foreground", font: "mono-xsmall" },
  title: { color: "foreground", font: "heading-h3" },
  description: { color: "muted-foreground", font: "body-small" },
  open: {
    width: 36,
    height: 36,
    radius: 9999,
    border: { width: 1, color: "border" },
    background: "background",
  },
  openHover: {
    width: 36,
    height: 36,
    radius: 9999,
    border: { width: 1, color: "border" },
    background: "primary",
  },
  impact: {
    width: 153,
    height: 24,
    padding: [3, 10, 3, 8],
    gap: 6,
    radius: 9999,
    background: "brand-subtle",
  },
  impactText: { color: "brand-foreground", font: "label-small" },
  tag: {
    width: 43,
    height: 26,
    padding: [4, 10, 4, 10],
    radius: 9999,
    border: { width: 1, color: "border" },
    background: "background",
    color: "foreground",
    font: "label-xsmall",
    lineHeight: 16,
  },
  more: {
    width: 34,
    height: 26,
    padding: [4, 10, 4, 10],
    radius: 9999,
    border: { width: 1, color: "border" },
    background: "background",
    color: "muted-foreground",
    font: "label-xsmall",
    lineHeight: 16,
  },
} satisfies ComponentFigma;
