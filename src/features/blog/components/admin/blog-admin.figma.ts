// Figma Admin v2 — Blog `98:3032` (Content `98:3178`) and Admin v2 — Write post `98:3312` (Content `98:3454`), read
// with the hosted Figma MCP (2026-12-08). Undrawn parts are compared against the nearest drawn look only (strict
// layer): the scheduled row and badge (OD-197), the row menu (`116:5653` look), the empty states (`101:4484` look),
// the schedule popover and the slash menu (the shared popover and Dropdown Menu looks, OD-189, OD-191), the conflict
// alert (the inline alert look) and the preview banner (`101:4648` look, OD-203).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const outlineButton = {
  height: 40,
  padding: [10, 16, 10, 16],
  gap: 8,
  radius: 8,
  border: { width: 1, color: "input" },
  background: "background",
  color: "foreground",
  font: "label-small",
} satisfies ComponentFigma[string];

const caption = {
  font: "caption",
  color: "muted-foreground",
  radius: 0,
} satisfies ComponentFigma[string];

export const blogListFigma = {
  // Page header 98:3191: 1104x58, items-end, gap 16; title block gap 4 (Heading/Admin Page over Body/Small).
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  title: { font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { font: "body-small", color: "foreground-secondary", radius: 0 },
  // Button / Write a post 98:3179: primary, 130x38, padding 10/16, gap 8, radius md, 16px pencil-edit-02.
  write: {
    width: 130,
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  // Toolbar 98:3196: 1104x45 with the bottom stroke, gap 12, items-end; tabs gap 24; search wrap padding-bottom 8.
  toolbar: {
    width: 1104,
    height: 45,
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Search 116:5495: 260x36, 1px `input`, radius md, padding 8/12, gap 8.
  search: {
    width: 260,
    height: 36,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Card / Posts 98:3220: 1104 wide, radius xl, 1px `border`, `card`, Shadow/sm.
  card: {
    width: 1104,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Rows 98:3221 (93 with the pill), 98:3245 (92), 98:3289 (91, no bottom stroke): padding 16/16/16/20, gap 16.
  rowPinned: {
    width: 1102,
    height: 93,
    padding: [16, 16, 16, 20],
    gap: 16,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  rowPublished: {
    width: 1102,
    height: 92,
    padding: [16, 16, 16, 20],
    gap: 16,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  rowDraft: { width: 1102, height: 91, padding: [16, 16, 16, 20], gap: 16, radius: 0 },
  // Stack 98:3222: gap 4; Title row 98:3223 gap 8.
  stack: { gap: 4, radius: 0 },
  titleRow: { gap: 8, radius: 0 },
  // Pinned 98:3224: 52x20, `success-subtle`, radius xs, padding 2/6, Label/XSmall `brand-foreground`.
  pinned: {
    width: 52,
    height: 20,
    padding: [2, 6, 2, 6],
    radius: 4,
    background: "success-subtle",
    color: "brand-foreground",
    font: "label-xsmall",
    lineHeight: 16,
  },
  // The link title: radius xs only shapes its focus ring.
  rowTitle: { font: "label-strong", color: "foreground", radius: 4 },
  excerpt: { ...caption, height: 16, lineHeight: 16 },
  // "No excerpt yet" 98:3293 is drawn in `destructive` (the spec text says muted; the drawing wins).
  noExcerpt: { font: "caption", color: "destructive", radius: 0, height: 16, lineHeight: 16 },
  meta: { ...caption, height: 16, lineHeight: 16 },
  // Status 98:3229: 110x22.
  status: { width: 110, radius: 0 },
  // Row actions 98:3233: gap 4; Icon button 44x44, 1px `input`, radius md, `background`, 22px icon.
  actions: { gap: 4, radius: 0 },
  iconButton: {
    width: 44,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
  },
  // Button / Continue writing 98:3300: outline, 161x40, trailing 16px arrow-right-02.
  continue: { ...outlineButton, width: 161 },
  // More posts 98:3310: 1102x43, `surface-subtle`, top stroke, padding 12/0/12/20, Label/Small `muted-foreground`.
  footer: {
    width: 1102,
    height: 43,
    padding: [12, 0, 12, 20],
    radius: 0,
    background: "surface-subtle",
    border: { width: [1, 0, 0, 0], color: "border" },
  },
  // The Load more button: radius xs only shapes its focus ring.
  footerText: { font: "label-small", color: "muted-foreground", radius: 4 },
} satisfies ComponentFigma;

export const blogEditorFigma = {
  // Editor bar 98:3455: 1184x65, `background`, bottom stroke, padding 12/24, gap 12.
  bar: {
    width: 1184,
    height: 65,
    padding: [12, 24, 12, 24],
    gap: 12,
    radius: 0,
    background: "background",
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Back 98:3456: 73x18, gap 4, 16px arrow-left-01, Label/Small `muted-foreground`.
  back: { width: 73, gap: 4, font: "label-small", color: "muted-foreground", radius: 4 },
  // Save status 98:3460: centred, gap 6, 14px check in `brand`, Caption `muted-foreground`.
  saveStatus: { gap: 6, radius: 0 },
  saveStatusText: { font: "caption", color: "muted-foreground", radius: 0 },
  // Button / Preview 98:3465: ghost, 104x38, 16px view.
  preview: {
    width: 104,
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    color: "foreground",
    font: "label-small",
  },
  // Button / Schedule 98:3477: outline, 116x40, 16px calendar-03.
  schedule: { ...outlineButton, width: 116 },
  // Button / Publish 98:3489: primary, 77x38, drawn at 50% (a blocking check fails).
  publish: {
    width: 77,
    height: 38,
    padding: [10, 16, 10, 16],
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  // Writing canvas 98:3498: 844 wide, `background`, padding 40/80/80, gap 20.
  canvas: { width: 844, padding: [40, 80, 80, 80], gap: 20, radius: 0, background: "background" },
  // Cover drop 98:3499: 684x120, dashed 1px `border-strong`, `surface-subtle`, radius xl, gap 8, 20px image-01.
  coverDrop: {
    width: 684,
    height: 120,
    gap: 8,
    radius: 14,
    background: "surface-subtle",
    border: { width: 1, color: "border-strong" },
    font: "body-small",
    color: "foreground-secondary",
  },
  // Title 98:3505: Heading/H1 (Bricolage Bold 40, -0.8) `foreground`, 684 wide.
  title: { width: 684, font: "heading-h1", color: "foreground", radius: 0 },
  // Post settings 98:3527: 340 wide, `surface-subtle`, left stroke, padding 24, gap 20.
  settings: {
    width: 340,
    padding: [24, 24, 24, 24],
    gap: 20,
    radius: 0,
    background: "surface-subtle",
    border: { width: [0, 0, 0, 1], color: "border" },
  },
  settingsTitle: { font: "heading-h4", color: "foreground", radius: 0 },
  // Status 98:3529: 291x22, gap 8, "Status" Label/Small.
  statusRow: { width: 291, gap: 8, radius: 0 },
  statusLabel: { font: "label-small", color: "foreground", radius: 0 },
  // Fields 291 wide: the shared Input / Textarea boxes (1px `input`, radius md, `background`).
  field: { width: 291, gap: 6, radius: 0 },
  fieldBox: {
    width: 291,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Field / URL slug 98:3534 is 291x106 with its helper (label 18 + 6 + box 44 + 6 + helper 16 + its row).
  slugBox: {
    width: 291,
    height: 44,
    padding: [10, 12, 10, 36],
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Field / Publish date 98:3551: 291x68; the box 291x44, padding 10/12, gap 8.
  publishDate: { width: 291, height: 68, gap: 6, radius: 0 },
  publishDateBox: {
    width: 291,
    height: 44,
    padding: [10, 12, 10, 12],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "body-small",
    color: "foreground",
  },
  // Textarea / Excerpt 98:3568: the box at least 88 high.
  excerptBox: { width: 291, height: 88, radius: 8, border: { width: 1, color: "input" } },
  // Chip input 98:3577: 291x44, padding 8, gap 6.
  chipBox: {
    width: 291,
    height: 44,
    padding: [8, 8, 8, 8],
    gap: 6,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Options 98:3588: 291x54, gap 14; each row 291x20, Label/Small, the 36x20 switch.
  options: { width: 291, height: 54, gap: 14, radius: 0 },
  // Search & sharing 2094:16890: 291 wide, top stroke, padding-top 20, gap 16.
  sharing: {
    width: 291,
    height: 557,
    padding: [20, 0, 0, 0],
    gap: 16,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
  },
  sharingTitle: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  sharingDescription: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Field / Meta title 2094:16894: 291x90 (the value wraps to two lines).
  metaTitle: { width: 291, height: 90, radius: 0 },
  // OG Image 2095:17397: 291x153, `app-background`, radius 10, padding 16, gap 2.
  ogCard: {
    width: 291,
    height: 153,
    padding: [16, 16, 16, 16],
    gap: 2,
    radius: 10,
    background: "app-background",
  },
  ogSize: { font: "mono-small", color: "muted-foreground", radius: 0 },
  // Button / Upload 2094:16925: outline, 102x40, 16px upload-04.
  ogUpload: { ...outlineButton, width: 102 },
  // Before publishing 98:3597: 291x140, `background`, 1px `border`, radius lg, padding 12/14, gap 8.
  checks: {
    width: 291,
    height: 140,
    padding: [12, 14, 12, 14],
    gap: 8,
    radius: 10,
    background: "background",
    border: { width: 1, color: "border" },
  },
  checksTitle: { font: "label-small", lineHeight: 18, color: "foreground", radius: 0 },
  checkMet: { font: "caption", lineHeight: 16, color: "foreground", gap: 8, radius: 0 },
  checkBlocking: { font: "caption", lineHeight: 16, color: "destructive", gap: 8, radius: 0 },
  checkAdvisory: { font: "caption", lineHeight: 16, color: "muted-foreground", gap: 8, radius: 0 },
  // Undrawn (OD-189): the schedule popover in the shared popover look (RTE-013): 320 wide, radius lg, 1px `border`,
  // `background`, padding 12, gap 12, Shadow/md.
  popover: {
    width: 320,
    padding: [12, 12, 12, 12],
    gap: 12,
    radius: 10,
    background: "background",
    border: { width: 1, color: "border" },
    shadow: "md",
  },
  // Undrawn: the conflict alert in the inline alert look (the Education sheet's): radius lg, padding 10/14.
  conflict: {
    padding: [10, 14, 10, 14],
    gap: 12,
    radius: 10,
    background: "destructive-subtle",
    border: { width: 1, color: "destructive-border" },
    font: "caption",
    lineHeight: 16,
    color: "destructive-strong",
  },
  // Undrawn (OD-203): the preview banner in the `101:4648` offline banner look.
  previewBanner: {
    padding: [10, 14, 10, 14],
    gap: 10,
    radius: 8,
    background: "warning-subtle",
    border: { width: 1, color: "warning-border" },
    font: "label-small",
    color: "foreground",
  },
} satisfies ComponentFigma;
