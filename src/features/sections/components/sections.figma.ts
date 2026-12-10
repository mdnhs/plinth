// Figma Admin v2 — Sections & layout `91:1178` (1440x900), read with the hosted Figma MCP (2026-12-05).
// Offsets (`at`) are from the row's top-left corner (border box).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const card = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
  shadow: "sm",
} as const;

export const sectionsFigma = {
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  // 373 wide in Figma with "just now"; the autosave text carries the real save time, so only height and gap are pinned.
  headerActions: { height: 40, gap: 8, radius: 0 },
  autosave: {
    height: 16,
    gap: 6,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  card: { width: 720, ...card },
  listHeader: {
    width: 718,
    height: 41,
    padding: [12, 20, 12, 20],
    gap: 8,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
    background: "surface-subtle",
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
  },
  row: {
    width: 718,
    height: 63,
    padding: [12, 16, 12, 12],
    gap: 14,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
    background: "background",
  },
  handle: { width: 18, height: 18 },
  index: { height: 16, font: "mono-small", color: "muted-foreground", radius: 0 },
  iconTile: { width: 34, height: 34, radius: 8, background: "muted", color: "foreground" },
  alwaysShown: {
    width: 95,
    height: 24,
    padding: [4, 8, 4, 8],
    radius: 9999,
    background: "muted",
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
  },
  edit: { width: 80, height: 38, radius: 8, background: "transparent" },
  // Drop slot 121:910 (padding 6/8, bottom stroke) and Slot 121:911 (702x60, radius lg, `success-subtle`).
  dropSlotRow: {
    width: 718,
    height: 73,
    padding: [6, 8, 6, 8],
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  dropSlot: {
    width: 702,
    height: 60,
    radius: 10,
    background: "success-subtle",
    font: "caption",
    lineHeight: 16,
    color: "success-foreground",
  },
  // Lifted row 91:1409: 692x64, 1px `border`, radius xl, `background`, Shadow/lg.
  liftedRow: {
    width: 692,
    height: 64,
    padding: [12, 16, 12, 12],
    gap: 14,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "lg",
  },
  preview: { width: 360, padding: [20, 20, 20, 20], gap: 12, ...card },
  previewTitle: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  miniPage: { width: 318, padding: [8, 8, 8, 8], gap: 6, radius: 10, background: "muted" },
  previewNavbar: {
    width: 302,
    height: 20,
    padding: [0, 10, 0, 10],
    gap: 6,
    radius: 6,
    background: "background",
  },
  previewHero: {
    width: 302,
    height: 44,
    padding: [0, 8, 0, 10],
    gap: 8,
    radius: 6,
    background: "background",
  },
  previewBlock: {
    width: 302,
    height: 30,
    padding: [0, 8, 0, 10],
    gap: 8,
    radius: 6,
    background: "background",
  },
  previewMoving: {
    width: 302,
    height: 30,
    radius: 6,
    background: "success-subtle",
    color: "success-foreground",
  },
  previewFooter: {
    width: 302,
    height: 22,
    radius: 6,
    background: "background",
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
  },
  tip: {
    width: 360,
    height: 58,
    padding: [12, 14, 12, 14],
    gap: 10,
    radius: 10,
    border: { width: 1, color: "success-border" },
    background: "success-subtle",
    color: "brand-foreground",
  },
  tipIcon: { width: 18, height: 18, radius: 0 },
} satisfies ComponentFigma;

export const sectionsRowOffsets = {
  handle: { x: 12, y: 22 },
  index: { x: 44, y: 23 },
  iconTile: { x: 73, y: 14 },
  alwaysShown: { x: 513, y: 19 },
  switch: { x: 572, y: 21 },
  edit: { x: 622, y: 12 },
} as const;

/**
 * The configurable rows as `91:1178` draws them (rows 02..09, after the locked Hero). Reference only: the default layout
 * follows the 1920 home instead (SEC-003, OD-75, OD-277). E2e checks that compare one row with its drawn row (its
 * number and bottom stroke) arrange this order first.
 */
export const sectionsDrawnOrder = [
  "experience",
  "github",
  "projects",
  "stack",
  "education",
  "blog",
  "contact",
  "testimonials",
] as const;
