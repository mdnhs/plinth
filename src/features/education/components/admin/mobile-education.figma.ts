// Education admin at 390 (EDU-050, EDU-051, OD-166, OD-172). Only the mobile Content row `108:4952` is drawn (read with
// the hosted Figma MCP, get_metadata and get_screenshot, 2026-12-07); the list cards, the bottom-sheet editor and its
// action bar are not drawn, so their values are the nearest drawn looks: the Experience card `108:5173`, the shared
// Bottom Sheet `116:809`, the mobile edit fields of `109:4940` and the Mobile Action Bar `109:4927`.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const educationContentRowFigma = {
  // Row / Education `108:4952`: 356x62, padding 12/12/12/14, gap 12, bottom 1px `border`.
  row: {
    width: 356,
    height: 62,
    padding: [12, 12, 12, 14],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Icon wrap `108:4953`: 36x36, padding 8, radius lg, `muted`, 20px mortarboard-01.
  icon: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 10, background: "muted" },
  // Count `108:4958`: 21x20 for "1" (the width follows the digit), padding 2/8, full radius, `muted`, Label/XSmall.
  count: {
    height: 20,
    padding: [2, 8, 2, 8],
    radius: 9999,
    background: "muted",
    font: "label-xsmall",
    lineHeight: 16,
    color: "muted-foreground",
  },
} satisfies ComponentFigma;

export const mobileEducationListFigma = {
  // The app bar trailing "+" (the `107:4773` look of `108:5117`): a 40px round button.
  appBarAction: { width: 40, height: 40, radius: 9999 },
  // Card (OD-172, the `108:5173` look without the ⋯ and the bottom row): 358x74 (14 + 44 + 14 inside the 1px
  // border), padding 14, gap 12, radius xl, 1px `border`, `card`, no shadow.
  card: {
    width: 358,
    height: 74,
    padding: [14, 14, 14, 14],
    gap: 12,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
  },
  // The 44px tile (the logo slot of `108:5173`): radius 10, `muted`, the 20px mortarboard-01 in `foreground` (OD-159).
  icon: { width: 44, height: 44, radius: 10, background: "muted", color: "foreground" },
  handle: { width: 44, height: 44, radius: 10 },
  text: { height: 37, gap: 2, radius: 0 },
  degree: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  line: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Badge / Status Published (the `97:3170` badge): 22 high, full radius, `success-subtle`.
  badge: { height: 22, radius: 9999, background: "success-subtle" },
  // Hint (`108:5218` look): padding-left 4, gap 6, 16px drag-drop-vertical, Caption `muted-foreground`.
  hint: {
    height: 16,
    padding: [0, 0, 0, 4],
    gap: 6,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
} satisfies ComponentFigma;

export const mobileEducationSheetFigma = {
  // The bottom sheet (OD-172, shared Bottom Sheet `116:809`): 390 wide, `background`, radius 3xl on the top corners,
  // Shadow/top, 12 below the top of the 844 screen.
  content: {
    width: 390,
    height: 832,
    radius: [28, 28, 0, 0],
    background: "background",
    shadow: "top",
  },
  // Grabber (`116:809`): 8 above and 10 below the 36x5 `border-strong` handle, radius 3.
  grabber: { width: 390, height: 23, padding: [8, 0, 10, 0], radius: 0 },
  handle: { width: 36, height: 5, radius: 3, background: "border-strong" },
  // Header: padding 0/12/12/20, gap 12, bottom 1px `border`; the Heading/H4 title over the Caption subtitle (gap 2).
  header: {
    width: 390,
    padding: [0, 12, 12, 20],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  subtitle: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  close: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 8 },
  // Body: padding 16 (the `109:4940` content), gap 18 (the `97:3195` field stack), single column.
  body: { width: 390, padding: [16, 16, 16, 16], gap: 18, radius: 0 },
  // Field (the `109:4964` field look): 358x68, label over the 40px input, gap 6.
  field: { width: 358, height: 68, radius: 0 },
  // A field with its helper (Result, "Leave empty to hide it on the site."): 68 + gap 6 + the 16px Caption line.
  fieldWithHelper: { width: 358, height: 90, radius: 0 },
  // Years (the dates of `109:4993`): side by side, gap 10, each 174 wide.
  years: { width: 358, height: 68, gap: 10, radius: 0 },
  // Mobile Action Bar (`109:4927`): 390 wide, padding 12/16/30, gap 10, top 1px `border`, `background`, Shadow/top.
  actionBar: {
    width: 390,
    padding: [12, 16, 30, 16],
    gap: 10,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "background",
    shadow: "top",
  },
  // The one primary button (OD-172, the `107:4914` Publish spanning the row): 358x38, radius md, `primary`.
  save: {
    width: 358,
    height: 38,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  // The Delete link (the Discard link look of `109:4927`, in `destructive`): Caption.
  delete: { font: "caption", lineHeight: 16, color: "destructive", radius: 0 },
} satisfies ComponentFigma;
