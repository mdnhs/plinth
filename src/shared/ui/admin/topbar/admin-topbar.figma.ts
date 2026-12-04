// Figma Admin / Topbar `89:1060`: 1184x64, px 32, gap 12, 1px bottom border, background fill.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const adminTopbarFigma = {
  root: {
    width: 1184,
    height: 64,
    padding: [0, 32, 0, 32],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
    background: "background",
  },
  section: {
    font: "body-small",
    color: "muted-foreground",
  },
  page: {
    font: "label-small",
    color: "foreground",
  },
  search: {
    width: 300,
    height: 36,
    padding: [8, 12, 8, 12],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  viewSite: {
    width: 113,
    height: 40,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
    font: "label-small",
  },
} satisfies ComponentFigma;

