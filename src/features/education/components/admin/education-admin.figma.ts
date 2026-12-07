// Figma Admin v2 — Education `97:2996` (Content `97:3137`) and Sheet / Edit education `97:3186`, read with the hosted
// Figma MCP (2026-12-07). Undrawn parts are compared against the nearest drawn look only (strict layer): the logo
// row (`100:5222`, OD-159), the new-entry header and footer (OD-165), the empty state (`101:4484`, OD-165), the
// Course and Certificate labels (OD-162).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const educationListFigma = {
  // Page header 97:3147: 1104x58, items-end, gap 16; title block gap 4; actions 145x38, gap 8.
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  title: { font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { font: "body-small", color: "foreground-secondary", radius: 0 },
  actions: { width: 145, height: 38, gap: 8, radius: 0 },
  // Button / Add education 97:3138: primary, padding 10/16, gap 8, radius md, Label/Small.
  add: {
    width: 145,
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  // Card / Education list 97:3152: 1104x78, radius xl, 1px `border`, `card`, Shadow/sm.
  card: {
    width: 1104,
    height: 78,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Row / BSc CSE 97:3153: 1102x76, padding 16, gap 16, `surface-subtle` (as drawn).
  row: {
    width: 1102,
    height: 76,
    padding: [16, 16, 16, 16],
    gap: 16,
    radius: 0,
    background: "surface-subtle",
  },
  // The handle button rounds its focus ring (radius xs, not drawn).
  handle: { width: 18, height: 18, radius: 4, color: "muted-foreground" },
  // Icon wrap 97:3161: 40x40, padding 10, radius md, `muted`; 20px mortarboard-01 in `foreground`.
  iconTile: {
    width: 40,
    height: 40,
    padding: [10, 10, 10, 10],
    radius: 8,
    background: "muted",
    color: "foreground",
  },
  // Stack 97:3166: gap 2; degree Label/Strong `foreground`, the institution line Caption `muted-foreground`.
  text: { height: 37, gap: 2, radius: 0 },
  degree: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  institution: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // 97:3169: Body/Small `foreground`, "2019 – 2023".
  years: { height: 22, font: "body-small", color: "foreground", radius: 0 },
  // Badge / Status 97:3170 Published: 86x22, radius full, `success-subtle`.
  badge: { width: 86, height: 22, radius: 9999, background: "success-subtle" },
  // Icon button / Edit 97:3173: 44x44, 1px `input`, radius md, `background`.
  edit: {
    width: 44,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Tip 97:3179: 537x16, gap 8, 16px alert-circle, Caption `muted-foreground`.
  tip: {
    width: 537,
    height: 16,
    gap: 8,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Undrawn (OD-165), the `101:4489` look: the 520-wide Empty State, padding 48/24, gap 12.
  firstRun: { width: 520, padding: [48, 24, 48, 24], gap: 12, radius: 0 },
} satisfies ComponentFigma;

export const educationSheetFigma = {
  // Sheet 97:3186: 480 wide, full height, `background`, Shadow/sheet, square corners, no stroke.
  sheet: { width: 480, height: 900, radius: 0, background: "background", shadow: "sheet" },
  // Sheet header 97:3187: 480x79, padding 18/16/18/24, gap 12, bottom 1px `border`.
  header: {
    width: 480,
    height: 79,
    padding: [18, 16, 18, 24],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // 97:3189 Heading/H3 `foreground` (24px line), 97:3190 Caption `muted-foreground`.
  title: { height: 24, font: "heading-h3", lineHeight: 24, color: "foreground", radius: 0 },
  description: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Close 97:3191: 36x36, padding 8, radius md, 20px cancel-01.
  close: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 8, color: "foreground" },
  // Sheet body 97:3195: 480x752, padding 20/24, gap 18.
  body: { width: 480, height: 752, padding: [20, 24, 20, 24], gap: 18, radius: 0 },
  // Type 97:3196: 432x64, gap 6; Segmented 116:5439 432x40, `muted`, padding 4, gap 2, radius lg.
  type: { width: 432, height: 64, gap: 6, radius: 0 },
  segmented: {
    width: 432,
    height: 40,
    padding: [4, 4, 4, 4],
    gap: 2,
    radius: 10,
    background: "muted",
  },
  // Field / Degree 97:3205 (Institution 97:3218, Location 97:3231): 432x68, gap 6.
  field: { width: 432, height: 68, gap: 6, radius: 0 },
  fieldLabel: { font: "label-small", lineHeight: 18, color: "foreground", radius: 0 },
  // Box: 44 high, 1px `input`, radius md, padding 10/12, Body/Small `foreground`.
  box: {
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "body-small",
    color: "foreground",
  },
  // Years 97:3246: 432x68, gap 12; Start 97:3247 / End 97:3260 210 wide.
  years: { width: 432, height: 68, gap: 12, radius: 0 },
  yearField: { width: 210, height: 68, gap: 6, radius: 0 },
  // Result (optional) 97:3273: 432x90 with the Caption helper.
  result: { width: 432, height: 90, gap: 6, radius: 0 },
  helper: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Toggle / Show 97:3286: 432x36, gap 12; Stack Label/Small + Caption, gap 2; Switch 36x20 (On: `brand`).
  show: { width: 432, height: 36, gap: 12, radius: 0 },
  switch: { width: 36, height: 20, radius: 9999, background: "brand" },
  // Sheet footer 97:3292: 480x69, padding 14/24, gap 8, top 1px `border`.
  footer: {
    width: 480,
    height: 69,
    padding: [14, 24, 14, 24],
    gap: 8,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
  },
  // Button / Delete 97:3293: ghost, 97x38, 16px delete-02, Label/Small `destructive`.
  delete: {
    width: 97,
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "transparent",
    color: "destructive",
    font: "label-small",
  },
  // Button / Cancel 97:3307: outline 77x40. Button / Save changes 97:3315: primary 117x38.
  cancel: {
    width: 77,
    height: 40,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
  },
  save: { width: 117, height: 38, radius: 8, background: "primary", color: "primary-foreground" },
  // Undrawn (OD-165): the new entry's primary "Add education" (the list's Add education width, 145, no icon here)
  // and no Delete; the Experience logo row look `100:5222` (OD-159): dashed `border`, radius lg, padding 14/16.
  logoRow: {
    width: 432,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 10,
    border: { width: 1, color: "border" },
  },
} satisfies ComponentFigma;
