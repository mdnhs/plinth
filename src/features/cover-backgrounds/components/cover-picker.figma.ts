// Figma `Dialog / Cover background` `135:5256` grid tiles, read with the hosted Figma MCP (2026-12-05).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const coverPickerFigma = {
  // Thumb 135:5324 (default, the applied background): 176x101, 1px `border`, radius lg; art 176x99 inside.
  thumb: { width: 176, height: 101, radius: 10, border: { width: 1, color: "border" } },
  // Thumb 135:5346 (selected): 2px `brand` border, so 176x103.
  thumbSelected: { width: 176, height: 103, radius: 10, border: { width: 2, color: "brand" } },
  // Active 135:5339: 60x20 at 7/7 inside the border, padding 2/8/2/6, gap 4, Caption `foreground` on `background`.
  active: {
    height: 20,
    padding: [2, 8, 2, 6],
    gap: 4,
    radius: 9999,
    background: "background",
    color: "foreground",
    font: "caption",
    lineHeight: 16,
  },
  // Selected 135:5358: 22px `brand` circle with the 14px tick.
  check: { width: 22, height: 22, radius: 9999, background: "brand" },
  // Meta 135:5342 / 135:5361: name Label/Small (Label/Strong when selected) over the Caption category.
  name: { font: "label-small", color: "foreground" },
  nameSelected: { font: "label-strong", color: "foreground" },
  tag: { font: "caption", color: "muted-foreground" },
} satisfies ComponentFigma;
