// Tech stack admin at 390 (TEC-050, TEC-051, TEC-053, TEC-076, OD-183). Only the mobile Content row `108:4961` is drawn
// (read with the hosted Figma MCP, get_metadata and get_screenshot, 2026-12-08). The page itself is undrawn (OD-183):
// the banner, the group cards and tiles at 358, the actions sheet, the bottom-sheet editor, the group dialogs as
// bottom sheets and the Display card are compared against the nearest drawn looks only: the desktop nodes of
// `97:2759` at 358 wide, the shared `· Actions (sheet)` `108:5278`, the shared Bottom Sheet `116:809`, the mobile edit
// fields of `109:4940` and the Mobile Action Bar `109:4927`.
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const techStackContentRowFigma = {
  // Row / Tech stack `108:4961`: 356x62, padding 12/12/12/14, gap 12, bottom 1px `border`.
  row: {
    width: 356,
    height: 62,
    padding: [12, 12, 12, 14],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Icon wrap `108:4962`: 36x36, padding 8, radius lg, `muted`, 20px code.
  icon: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 10, background: "muted" },
  // Meta `108:4966` "3 logos missing": Caption in `destructive` (OD-181, the nav count tone).
  summary: { height: 16, font: "caption", lineHeight: 16, color: "destructive", radius: 0 },
  // Count `108:4967`: 29x20 for "14" (the width is not pinned: it follows the digits, and Chrome sets "14" 28 wide),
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

export const mobileTechStackFigma = {
  // The app bar trailing "+" (the `107:4773` look of `108:5117`): a 40px round button.
  appBarAction: { width: 40, height: 40, radius: 9999 },
  // Banner, compact (the `97:2785` look at 358): the same fill, stroke, radius and padding; Upload logos 44 high,
  // under the text (32 in: the 20px icon and the 12 gap).
  banner: {
    width: 358,
    padding: [12, 12, 12, 16],
    gap: 12,
    radius: 10,
    border: { width: 1, color: "destructive-border" },
    background: "destructive-subtle",
  },
  bannerUpload: {
    width: 138,
    height: 44,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Group card (`97:2805` at 358): radius xl, 1px `border`, `card`, Shadow/sm.
  card: {
    width: 358,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Group header (`97:2806` without the handle): 356x65, padding 16/12/16/16, gap 10, bottom `border`.
  cardHeader: {
    width: 356,
    height: 65,
    padding: [16, 12, 16, 16],
    gap: 10,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // More `105:4598`: 32, padding 6, radius md (the 44px hit area is a pseudo-element).
  more: { width: 32, height: 32, padding: [6, 6, 6, 6], radius: 8, color: "foreground" },
  // Grid (`97:2822` at 358): 356 wide, padding 16/10 (three 104px tiles and two 12px gaps fill the 336 inside), gap 12.
  grid: { width: 356, padding: [16, 10, 16, 10], gap: 12, radius: 0 },
  // Tiles as `97:2908` / `97:2823`, 104 wide.
  tile: {
    width: 104,
    padding: [14, 12, 12, 12],
    gap: 10,
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
  },
  // Hint (`108:5218` look): 16px drag-drop-vertical, gap 6, Caption `muted-foreground`, 4 in from the tiles.
  hint: {
    height: 32,
    padding: [0, 10, 16, 14],
    gap: 6,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Add group below the groups (OD-183): the outline Button `97:2760` at 358x44.
  addGroup: {
    width: 358,
    height: 44,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
    font: "label-small",
  },
  // Display card (`97:2961` at 358): padding 20, gap 16, radius xl, 1px `border`, `card`, Shadow/sm.
  display: {
    width: 358,
    padding: [20, 20, 20, 20],
    gap: 16,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Field / Scroll speed (`97:2981` at 318 inside the 358 card): the 44px box.
  speedField: { width: 316, height: 68, gap: 6, radius: 0 },
} satisfies ComponentFigma;

export const mobileTechStackSheetFigma = {
  // The bottom-sheet editor (OD-172 / OD-183, shared Bottom Sheet `116:809`): 390 wide, `background`, radius 3xl on
  // the top corners, Shadow/top, 12 below the top of the 844 screen.
  content: {
    width: 390,
    height: 832,
    radius: [28, 28, 0, 0],
    background: "background",
    shadow: "top",
  },
  grabber: { width: 390, height: 23, padding: [8, 0, 10, 0], radius: 0 },
  handle: { width: 36, height: 5, radius: 3, background: "border-strong" },
  header: {
    width: 390,
    padding: [0, 12, 12, 20],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  close: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 8 },
  // Body: padding 16 (the `109:4940` content), gap 18, single column; fields 358 wide.
  body: { width: 390, padding: [16, 16, 16, 16], gap: 18, radius: 0 },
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
  save: {
    width: 358,
    height: 38,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  delete: { font: "caption", lineHeight: 16, color: "destructive", radius: 0 },
} satisfies ComponentFigma;

export const mobileGroupDialogFigma = {
  // The group dialogs below lg (TEC-053, OD-183; the shared Bottom Sheet `116:809` look holding the `87:873` content):
  // 390 wide at the bottom, `background`, radius 3xl on the top corners, Shadow/top, padding 23/24/34, gap 20.
  content: {
    width: 390,
    padding: [23, 24, 34, 24],
    gap: 20,
    radius: [28, 28, 0, 0],
    background: "background",
    shadow: "top",
  },
  handle: { width: 36, height: 5, radius: 3, background: "border-strong" },
  // The footer buttons share the 342 row (gap 8), 44 high (their widths follow the labels within the row).
  button: { height: 44, radius: 8 },
} satisfies ComponentFigma;
