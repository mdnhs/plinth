// Figma Field / Details `100:5236` (670x204), hosted get_design_context + get_metadata (2026-12-05).
// Label row 100:5237 (Label/Small 13 + Caption 12 hint, gap 8), gap 6, Editor 100:5240 (1px `input`, radius
// md, `background`): Toolbar 100:5241 (668x39, `surface-subtle`, 1px `border` bottom, padding 6, gap 2) with
// Paragraph ▾ 86x26, B 24x24 (Label/Badge, pressed `muted`), I 20x26, U 26x26, • List 50x26 (pressed),
// 1. List 50x26, Link / Image / Code 28x24 (padding 4/6, 16px icons, no radius), 1x18 `border` separators;
// Document 100:5263 (668x139, padding 14/16/16/16, gap 8): Heading/H4 heading (19) and Body/Small lines.
import type { ComponentFigma } from "@/shared/lib/figma-types";

type Entry = ComponentFigma[string];
const tool: Entry = { padding: [4, 8, 4, 8], radius: 6, color: "foreground" };
const textTool: Entry = { ...tool, height: 26, font: "label-small", lineHeight: 18 };

export const richTextEditorFigma = {
  field: { width: 670, height: 204, gap: 6 },
  label: { height: 18, font: "label-small", lineHeight: 18, color: "foreground" },
  hint: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground" },
  box: {
    width: 670,
    height: 180,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  toolbar: {
    width: 668,
    height: 39,
    padding: [6, 6, 6, 6],
    gap: 2,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
    background: "surface-subtle",
  },
  paragraph: {
    ...textTool,
    width: 86,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  boldPressed: {
    ...tool,
    width: 24,
    height: 24,
    font: "label-badge",
    lineHeight: 16,
    background: "muted",
    border: { width: 0, color: "border" },
  },
  boldIdle: {
    ...tool,
    width: 24,
    height: 24,
    font: "label-badge",
    lineHeight: 16,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  italic: {
    ...textTool,
    width: 20,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  underline: {
    ...textTool,
    width: 26,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  bulletPressed: {
    ...textTool,
    width: 50,
    background: "muted",
    border: { width: 0, color: "border" },
  },
  bulletIdle: {
    ...textTool,
    width: 50,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  numbered: {
    ...textTool,
    width: 50,
    background: "transparent",
    border: { width: 0, color: "border" },
  },
  iconTool: {
    width: 28,
    height: 24,
    padding: [4, 6, 4, 6],
    radius: 0,
    border: { width: 0, color: "border" },
    background: "transparent",
    color: "foreground",
  },
  separator: { width: 1, height: 18, radius: 0, background: "border" },
  document: {
    width: 668,
    height: 139,
    padding: [14, 16, 16, 16],
    gap: 8,
    radius: 0,
    border: { width: 0, color: "border" },
    font: "body-small",
    color: "foreground",
  },
  heading: { width: 636, height: 19, font: "heading-h4", lineHeight: 19, color: "foreground" },
  line: { width: 636, height: 22, font: "body-small", lineHeight: 22, color: "foreground" },
} satisfies ComponentFigma;
