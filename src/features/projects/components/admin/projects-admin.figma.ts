// Figma Admin v2 — Projects `94:1950`, Edit project `163:6719` and Tile / Empty · Projects (first run) `101:4484`,
// read with the hosted Figma MCP (2026-12-06). Undrawn parts (row menu, reorder mode, grid view) are compared against
// the nearest drawn look (OD-143): `116:5653`, the table row, the mobile card `109:5128`.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const card = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
  shadow: "sm",
} as const;

export const projectListFigma = {
  // Page header 94:2122: 1104x58, gap 16; title block gap 4; actions gap 8 (Reorder 107, Add project 127).
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  title: { font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { font: "body-small", color: "foreground-secondary", radius: 0 },
  actions: { height: 40, gap: 8, radius: 0 },
  // Toolbar 94:2128: 1104x45, bottom 1px `border`, gap 12; tools 94:2142 318x44, padding-bottom 8, gap 8.
  toolbar: {
    width: 1104,
    height: 45,
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  tools: { width: 318, height: 44, gap: 8, padding: [0, 0, 8, 0], radius: 0 },
  // Search 116:5488: 240x36, 1px `input`, radius md.
  search: {
    width: 240,
    height: 36,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // View toggle 94:2148: 70x36, `muted`, padding 2, gap 2, radius md; option 32x32, padding 8, radius sm.
  viewToggle: {
    width: 70,
    height: 36,
    padding: [2, 2, 2, 2],
    gap: 2,
    radius: 8,
    background: "muted",
  },
  viewOptionActive: {
    width: 32,
    height: 32,
    padding: [8, 8, 8, 8],
    radius: 6,
    background: "background",
    shadow: "xs",
  },
  // Bulk actions 94:2160: 1104x42, `primary`, padding 6/8/6/16, gap 12, radius lg.
  bulk: {
    width: 1104,
    height: 42,
    padding: [6, 8, 6, 16],
    gap: 12,
    radius: 10,
    background: "primary",
  },
  bulkCount: { font: "label-strong", lineHeight: 19, color: "primary-foreground", radius: 0 },
  bulkAction: {
    height: 30,
    padding: [6, 10, 6, 10],
    gap: 6,
    radius: 6,
    font: "label-small",
    lineHeight: 18,
    color: "primary-foreground",
  },
  bulkDelete: { height: 30, radius: 6, color: "destructive-border" },
  bulkClear: { width: 28, height: 28, padding: [6, 6, 6, 6], radius: 6 },
  // Card 94:2184: 1104x385 (head 39, four rows of 69, the last row 68).
  card: { ...card, width: 1104, height: 385 },
  // Table head 94:2185: 1102x39, `surface-subtle`, padding 10/16, gap 16, Label/Group `foreground-secondary`.
  head: {
    width: 1102,
    height: 39,
    padding: [10, 16, 10, 16],
    gap: 16,
    background: "surface-subtle",
    color: "foreground-secondary",
    font: "label-group",
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Rows 94:2196 (69 with the stroke) and the draft row 94:2334 (68, last): padding 12/16, gap 16.
  row: {
    width: 1102,
    height: 69,
    padding: [12, 16, 12, 16],
    gap: 16,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  lastRow: {
    width: 1102,
    height: 68,
    padding: [12, 16, 12, 16],
    gap: 16,
    radius: 0,
    border: { width: 0, color: "border" },
  },
  // Tripwell 94:2230 is drawn selected: `brand-subtle`.
  selectedRow: { background: "brand-subtle", radius: 0 },
  hoverRow: { background: "surface-subtle", radius: 0 },
  // Project 94:2198: 44 high, gap 14; thumbnail 72x44 radius sm; the empty one 94:2337 `muted`, dashed `border-strong`.
  project: { height: 44, gap: 14, radius: 0 },
  thumb: { width: 72, height: 44, radius: 6 },
  emptyThumb: {
    width: 72,
    height: 44,
    radius: 6,
    background: "muted",
    border: { width: 1, color: "border-strong" },
  },
  name: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  // On homepage 94:2203: 93x22, 1px `border`, radius xs, padding 2/6, Caption `muted-foreground`.
  homeBadge: {
    height: 22,
    padding: [2, 6, 2, 6],
    radius: 4,
    border: { width: 1, color: "border" },
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
  },
  host: { height: 16, font: "mono-small", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Warning 94:2345: gap 4, Caption `destructive`.
  warning: { height: 16, gap: 4, font: "caption", lineHeight: 16, color: "destructive", radius: 0 },
  // Tags 94:2206: 230x20, gap 4; tag `muted`, radius xs, padding 2/6, Caption `foreground`.
  tags: { width: 230, height: 20, gap: 4, radius: 0 },
  tag: {
    height: 20,
    padding: [2, 6, 2, 6],
    radius: 4,
    background: "muted",
    font: "caption",
    lineHeight: 16,
    color: "foreground",
  },
  updated: {
    width: 100,
    height: 20,
    font: "caption",
    lineHeight: 20,
    color: "muted-foreground",
    radius: 0,
  },
  // Row actions 94:2218: 112x44, gap 4, end-aligned; icon buttons 44, 1px `input`, radius md.
  actionsCell: { width: 112, height: 44, gap: 4, radius: 0 },
  iconButton: {
    width: 44,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Continue 94:2360: outline button, padding 10/16, gap 8, radius md.
  continue: {
    height: 40,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "label-small",
    lineHeight: 18,
    color: "foreground",
  },
  footnote: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Empty State 101:4489 (first run): 520x281, padding 48/24, gap 12; icon wrap `muted`, radius xl, padding 12.
  firstRun: { width: 520, height: 281, padding: [48, 24, 48, 24], gap: 12, radius: 0 },
  emptyIcon: { width: 48, height: 48, padding: [12, 12, 12, 12], radius: 14, background: "muted" },
  emptyTitle: { font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  emptyDescription: { font: "body-small", color: "foreground-secondary", radius: 0 },
  // Row menu (undrawn for projects, OD-143): the `116:5653` look, 210 wide, `background`, 1px `border`, radius lg,
  // padding 4, Shadow/md.
  menu: {
    width: 210,
    padding: [4, 4, 4, 4],
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "md",
  },
  // Reorder mode (undrawn, OD-143): the row keeps the drawn box; the 18px handle sits in the checkbox column.
  handle: { width: 18, height: 18, radius: 4, color: "muted-foreground" },
  // Grid view (undrawn, OD-143): the card look of 109:5128 (`card`, 1px `border`, radius xl, padding 10/8/10/10,
  // gap 12, 64px thumbnail radius lg).
  gridCard: {
    padding: [10, 8, 10, 10],
    gap: 12,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
  },
  gridThumb: { width: 64, height: 64, radius: 10 },
} satisfies ComponentFigma;

export const projectEditorFigma = {
  // Header group 163:6724: 1104x90, gap 12; back link Label/Small `muted-foreground`, gap 4.
  headerGroup: { width: 1104, height: 90, gap: 12, radius: 0 },
  // radius 4 is ours: the focus ring of the link (the node has none).
  backLink: { height: 18, gap: 4, font: "label-small", color: "muted-foreground", radius: 4 },
  pageTitle: { height: 32, font: "heading-admin-page", color: "foreground", radius: 0 },
  card: { ...card, width: 720 },
  // Card headers: padding 16/24, 70 high with a Caption (Basics, Content, Gallery), 52 with a title only.
  header: {
    width: 718,
    height: 70,
    padding: [16, 24, 16, 24],
    gap: 2,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  headerTitleOnly: {
    width: 718,
    height: 52,
    padding: [16, 24, 16, 24],
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  body: { width: 718, padding: [20, 24, 24, 24], gap: 20, radius: 0 },
  galleryBody: { width: 718, padding: [20, 24, 24, 24], gap: 16, radius: 0 },
  basics: { height: 552 },
  content: { height: 814 },
  gallery: { height: 876 },
  sharing: { height: 382 },
  visibility: { height: 190 },
  // Basics rows 163:6744 / 163:6747: 670x68, gap 16; 163:6750: 670x90 (Source code with its helper).
  fieldRow: { width: 670, height: 68, gap: 16, radius: 0 },
  fieldRowHelper: { width: 670, height: 90, gap: 16, radius: 0 },
  // Toggle 163:6753: 670x36, gap 16.
  toggle: { width: 670, height: 36, gap: 16, radius: 0 },
  // Cover image 163:6758: 670x94, dashed 1px `border`, radius lg, padding 14/16, gap 16; thumbnail 96x64, radius 8.
  coverRow: {
    width: 670,
    height: 94,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 10,
    border: { width: 1, color: "border" },
  },
  coverThumb: { width: 96, height: 64, radius: 8, border: { width: 1, color: "border" } },
  // Stack chip input 163:6808: padding 8, gap 6, radius md, 1px `input` at rest.
  chipBox: {
    width: 670,
    padding: [8, 8, 8, 8],
    gap: 6,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Detail page URL box 163:6834: 670x44, radius md; prefix `muted`, padding 10/12, right 1px `border`.
  slugBox: {
    width: 670,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  slugPrefix: {
    height: 42,
    padding: [10, 12, 10, 12],
    background: "muted",
    color: "muted-foreground",
    font: "body-small",
    radius: 0,
    border: { width: [0, 1, 0, 0], color: "border" },
  },
  // Dropzone 163:6846: 670x87, `surface-subtle`, dashed 1px `border-strong`, radius 12, padding 16, gap 14.
  dropzone: {
    width: 670,
    height: 87,
    padding: [16, 16, 16, 16],
    gap: 14,
    radius: 12,
    border: { width: 1, color: "border-strong" },
    background: "surface-subtle",
  },
  galleryLabel: { width: 670, height: 20, gap: 8, radius: 0 },
  // Search & sharing 2093:16956: share card 260 wide, gap 8; OG card 260x210, radius lg.
  shareCard: { width: 260, gap: 8, radius: 0 },
  ogCard: { width: 260, height: 210, radius: 10, border: { width: 1, color: "border" } },
  // Danger zone 163:6882: 720x74, 1px `destructive-border`, radius xl, padding 16/20, gap 16.
  danger: {
    width: 720,
    height: 74,
    padding: [16, 20, 16, 20],
    gap: 16,
    radius: 14,
    border: { width: 1, color: "destructive-border" },
    background: "card",
    shadow: "sm",
  },
  // Live preview 163:6888: 360x294; header 358x61 padding 16/12/16/16 gap 8; stage `surface-subtle` padding 16.
  preview: { ...card, width: 360, height: 294 },
  previewHeader: {
    width: 358,
    height: 61,
    padding: [16, 12, 16, 16],
    gap: 8,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  stage: {
    width: 358,
    height: 193,
    padding: [16, 16, 16, 16],
    background: "surface-subtle",
    radius: 0,
  },
  previewCard: {
    width: 326,
    height: 161,
    padding: [16, 16, 16, 16],
    gap: 8,
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
  },
  previewCover: { width: 32, height: 32, radius: 6 },
  previewFooter: {
    width: 358,
    height: 38,
    padding: [10, 16, 12, 16],
    gap: 6,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Ready to publish 163:6918: 360x208, padding 16, gap 10.
  ready: { ...card, width: 360, height: 208, padding: [16, 16, 16, 16], gap: 10 },
} satisfies ComponentFigma;

// The shared Admin / Save Bar (`87:730` look) as the project editor shows it (`163:6938`).
export const projectSaveBarFigma = {
  bar: {
    width: 760,
    height: 62,
    padding: [10, 16, 10, 16],
    gap: 12,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "md",
  },
} satisfies ComponentFigma;
