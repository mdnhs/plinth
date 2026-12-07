// Blog admin at 390 (BLG-050..BLG-054, OD-198). Only the mobile Content row `108:4970` is drawn (read with the hosted
// Figma MCP, get_metadata and get_screenshot, 2026-12-08: 356x61, the last row of the Content card, so no bottom
// stroke). The rest is undrawn (OD-198) and compared strictly against the nearest drawn looks: the Projects mobile
// filter and card (`116:5460`, `109:5128`, without the thumbnail), the shared `· Actions (sheet)` `108:5278`, the
// `109:4940` edit screen, the OD-172 bottom-sheet editor (shared Bottom Sheet `116:809`) and the Mobile Action Bar
// `107:4960` / `109:4927`.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const blogContentRowFigma = {
  // Row / Blog `108:4970`: 356x61, padding 12/12/12/14, gap 12; no stroke (the last row).
  row: { width: 356, height: 61, padding: [12, 12, 12, 14], gap: 12, radius: 0 },
  // Icon wrap `108:4971`: 36x36, padding 8, radius lg, `muted`, 20px note-edit.
  icon: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 10, background: "muted" },
  // Stack `108:4973`: Title Label/Strong (19) over Meta "5 published · 1 draft" Caption `muted-foreground`, gap 2.
  stack: { width: 216, height: 37, gap: 2, radius: 0 },
  summary: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Count `108:4976`: 24x20 for "6" (the width is not pinned: it follows the digit, which Chrome sets 23.5 wide),
  // padding 2/8, full radius, `muted`, Label/XSmall `muted-foreground`.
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

export const mobileBlogListFigma = {
  // The app bar's search and + (the `107:4773` look): 40px round buttons.
  appBarAction: { width: 40, height: 40, radius: 9999 },
  // The filter (the Segmented Control of `116:5460`): 40 high, padding 4, gap 2, radius lg, `muted`; four segments
  // at their label widths, filling 358 (it scrolls sideways when larger counts do not fit; OD-198).
  filter: { height: 40, padding: [4, 4, 4, 4], gap: 2, radius: 10, background: "muted" },
  segment: { height: 30, padding: [6, 12, 6, 12], radius: 8 },
  // Card (`109:5128` look without the thumbnail): 358 wide, padding 10/8/10/14, gap 12, radius xl, 1px `border`,
  // `card`, no shadow.
  card: {
    width: 358,
    padding: [10, 8, 10, 14],
    gap: 12,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
  },
  // Stack: gap 4; the title Label/Strong on a 19px line (two lines at most), the meta Caption `muted-foreground`.
  stack: { width: 282, gap: 4, radius: 0 },
  title: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  meta: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // "Pinned" (the desktop pill `98:3225`): 52x20, padding 2/6, radius xs, `success-subtle`, Label/XSmall.
  pinned: {
    width: 52,
    height: 20,
    padding: [2, 6, 2, 6],
    radius: 4,
    background: "success-subtle",
    font: "label-xsmall",
    lineHeight: 16,
    color: "brand-foreground",
  },
  // More (`109:5136`): 40x40, full radius.
  more: { width: 40, height: 40, radius: 9999 },
} satisfies ComponentFigma;

export const mobileBlogEditorFigma = {
  // The canvas at 358 (the page's 16px padding): cover, title, body; gap 20.
  canvas: { width: 358, gap: 20, padding: [0, 0, 0, 0], radius: 0 },
  // Title: Heading/H2 below lg (OD-198), `foreground`.
  title: { width: 358, font: "heading-h2", color: "foreground", radius: 0 },
  // "Post settings" (an outline Button `97:2760` row): 358x44, padding 10/16, gap 10, radius md, 1px `input`.
  settingsButton: {
    width: 358,
    height: 44,
    padding: [10, 16, 10, 16],
    gap: 10,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "label-small",
    color: "foreground",
  },
  // Mobile Action Bar (`107:4960` / `109:4927`): 390 wide, padding 12/16/30, gap 10, top 1px `border`, Shadow/top;
  // the status line Caption, the Schedule link, one full-width Publish (358x38).
  actionBar: {
    width: 390,
    padding: [12, 16, 30, 16],
    gap: 10,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "background",
    shadow: "top",
  },
  publish: { width: 358, height: 38, radius: 8, background: "primary" },
  scheduleLink: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
} satisfies ComponentFigma;

export const mobileBlogSettingsSheetFigma = {
  // The OD-172 bottom-sheet editor: 390 wide, radius 3xl on the top corners, Shadow/top, 12 below the top of 844.
  content: {
    width: 390,
    height: 832,
    radius: [28, 28, 0, 0],
    background: "background",
    shadow: "top",
  },
  header: {
    width: 390,
    padding: [0, 12, 12, 20],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  close: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 8 },
  body: { width: 390, padding: [16, 16, 16, 16], gap: 18, radius: 0 },
  // The fields at 358 (the body's 16px padding).
  fields: { width: 358, gap: 20, radius: 0 },
} satisfies ComponentFigma;

export const mobileBlogSlashSheetFigma = {
  // The shared Bottom Sheet `116:809`: 390 wide, radius 3xl top corners, padding 8/12/34, Shadow/top.
  content: {
    width: 390,
    padding: [8, 12, 34, 12],
    radius: [28, 28, 0, 0],
    background: "background",
    shadow: "top",
  },
  // Its rows are the shared Bottom Sheet's Menu Items (`bottomSheetFigma.item`: 366x46, padding 14/10, radius sm).
} satisfies ComponentFigma;
