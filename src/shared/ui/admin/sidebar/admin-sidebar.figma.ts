// Figma Admin / Sidebar `89:893`: 256x900, 1px right border, background fill.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const adminSidebarFigma = {
  root: {
    width: 256,
    height: 900,
    radius: 0,
    border: { width: [0, 1, 0, 0], color: "border" },
    background: "background",
  },
  account: {
    width: 255,
    height: 68,
    padding: [16, 16, 16, 16],
    gap: 10,
  },
  siteStatus: {
    width: 231,
    height: 54,
    padding: [10, 10, 10, 10],
    gap: 10,
    radius: 10,
    background: "muted",
  },
  footer: {
    width: 255,
    padding: [12, 12, 12, 12],
    gap: 4,
    border: { width: [1, 0, 0, 0], color: "border" },
  },
} satisfies ComponentFigma;

