// `/admin/testimonials` is not drawn (OD-231): strict layer only, against the nearest drawn looks, read with the
// hosted Figma MCP (2026-12-08): the Education list `97:2996` (header `97:3147`, card `97:3152`, row `97:3153`), the
// Education sheet `97:3186`, the Experience logo row `100:5222` (here a circle), the shared Dialog `87:873`, the
// Empty State (`101:4484` look) and the sidebar item `89:893` (Admin / Nav Item Default `85:649`). Drawn and with a
// pixel baseline: the Sections row `91:1592` ("09", "Testimonials", "3 quotes", 718x62, the last row, no bottom
// stroke) and its live-order block `121:7069` (302x30, padding 0/8/0/10, gap 8, radius sm, `background`).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const testimonialsListFigma = {
  // Page header (97:3147 look): 1104x58, items-end, gap 16; title block gap 4; actions gap 8.
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  title: { font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { font: "body-small", color: "foreground-secondary", radius: 0 },
  actions: { height: 38, gap: 8, radius: 0 },
  // Button / Add (97:3138 look): primary, padding 10/16, gap 8, radius md, Label/Small; width follows the label.
  add: {
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  // Card (97:3152 look): 1104 wide, radius xl, 1px `border`, `card`, Shadow/sm; 3 rows of 76 + 1px between + 2px.
  card: {
    width: 1104,
    height: 3 * 76 + 2 + 2,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Row (97:3153 look): 1102x76 (the last row has no bottom stroke), padding 16, gap 16, `surface-subtle`.
  row: {
    width: 1102,
    height: 76,
    padding: [16, 16, 16, 16],
    gap: 16,
    radius: 0,
    background: "surface-subtle",
  },
  handle: { width: 18, height: 18, radius: 4, color: "muted-foreground" },
  // Avatar 115:848 at 40: a circle, Label/Strong `foreground` initials; tints brand-muted / warning-subtle / muted.
  avatar: {
    width: 40,
    height: 40,
    radius: 9999,
    background: "brand-muted",
    font: "label-strong",
    color: "foreground",
  },
  avatarWarning: { width: 40, height: 40, radius: 9999, background: "warning-subtle" },
  avatarMuted: { width: 40, height: 40, radius: 9999, background: "muted" },
  // Stack (97:3166 look): gap 2; name Label/Strong `foreground`, the role line Caption `muted-foreground`.
  text: { width: 220, height: 37, gap: 2, radius: 0 },
  name: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  role: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // The quote's first line: Body/Small `foreground-secondary`, one line.
  quote: {
    height: 22,
    font: "body-small",
    lineHeight: 22,
    color: "foreground-secondary",
    radius: 0,
  },
  // Badge / Status (97:3170 look): Published 86x22, radius full, `success-subtle`.
  badge: { width: 86, height: 22, radius: 9999, background: "success-subtle" },
  // Icon button / Edit (97:3173 look): 44x44, 1px `input`, radius md, `background`.
  edit: {
    width: 44,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // The `101:4489` look: the 520-wide Empty State, padding 48/24, gap 12.
  firstRun: { width: 520, padding: [48, 24, 48, 24], gap: 12, radius: 0 },
} satisfies ComponentFigma;

export const testimonialsSheetFigma = {
  // Sheet (97:3186 frame): 480 wide, full height, `background`, Shadow/sheet, square corners, no stroke.
  sheet: { width: 480, height: 900, radius: 0, background: "background", shadow: "sheet" },
  header: {
    width: 480,
    height: 79,
    padding: [18, 16, 18, 24],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 24, font: "heading-h3", lineHeight: 24, color: "foreground", radius: 0 },
  description: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  close: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 8, color: "foreground" },
  body: { width: 480, height: 752, padding: [20, 24, 20, 24], gap: 18, radius: 0 },
  // Quote: the Textarea 87:718 at 432 (label row with the counter, box min 88, helper), gap 6.
  quoteField: { width: 432, gap: 6, radius: 0 },
  quoteCounter: {
    height: 16,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  quoteBox: {
    width: 432,
    padding: [10, 12, 10, 12],
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "body-small",
    lineHeight: 22,
    color: "foreground",
  },
  // Field / Degree 97:3205 look (Name; Role and Company): 432x68, gap 6; Initials with its helper 432x90.
  field: { width: 432, height: 68, gap: 6, radius: 0 },
  fieldWithHelper: { width: 432, height: 90, gap: 6, radius: 0 },
  fieldLabel: { font: "label-small", lineHeight: 18, color: "foreground", radius: 0 },
  box: {
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "body-small",
    color: "foreground",
  },
  helper: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Photo row: the Experience logo row 100:5222 look (dashed `border`, radius lg, padding 14/16, gap 16), circle 48.
  photoRow: {
    width: 432,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 10,
    border: { width: 1, color: "border" },
  },
  photoInitials: { width: 48, height: 48, radius: 9999, background: "brand-muted" },
  // Toggle / Show 97:3286 look: 432x36, gap 12; Switch 36x20 (On: `brand`).
  show: { width: 432, height: 36, gap: 12, radius: 0 },
  switch: { width: 36, height: 20, radius: 9999, background: "brand" },
  footer: {
    width: 480,
    height: 69,
    padding: [14, 24, 14, 24],
    gap: 8,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
  },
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
  cancel: {
    width: 77,
    height: 40,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
  },
  save: { width: 117, height: 38, radius: 8, background: "primary", color: "primary-foreground" },
} satisfies ComponentFigma;
