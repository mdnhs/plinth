// Figma Textarea `87:718` (480x134), hosted get_design_context + get_metadata (2026-11-25). Label row 18
// (Label/Small 13 + Caption 12 counter, gap 8), Box min-height 88 (1px border, padding 10/12, radius
// md, Body/Small 14/22, the 2-line value is 44 high), Helper Caption 12 (16 line); gap 6.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const textareaFigma = {
  frame: { width: 480, height: 134, gap: 6 },
  "label-row": { width: 480, height: 18, gap: 8 },
  label: { height: 18, font: "label-small", lineHeight: 18, color: "foreground" },
  counter: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground" },
  box: {
    width: 480,
    height: 88,
    padding: [10, 12, 10, 12],
    radius: 8,
    background: "background",
    color: "foreground",
    font: "body-small",
    lineHeight: 22,
    border: { width: 1, color: "input" },
  },
  helper: { width: 480, height: 16, font: "caption", lineHeight: 16, color: "muted-foreground" },
  "error-box": {
    width: 480,
    height: 88,
    padding: [10, 12, 10, 12],
    radius: 8,
    background: "background",
    color: "foreground",
    font: "body-small",
    lineHeight: 22,
    border: { width: 1, color: "destructive" },
  },
  "disabled-box": {
    width: 480,
    height: 88,
    padding: [10, 12, 10, 12],
    radius: 8,
    background: "muted",
    color: "muted-foreground",
    font: "body-small",
    lineHeight: 22,
    border: { width: 1, color: "input" },
  },
} satisfies ComponentFigma;
