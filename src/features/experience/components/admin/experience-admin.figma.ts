// Figma Admin v2 — Experience `92:1451`, Edit experience `2062:8518` and Admin / Gallery Item `152:6663`, read with
// the hosted Figma MCP (2026-12-05).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const card = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
  shadow: "sm",
} as const;

export const experienceListFigma = {
  // Page header 92:1619: 1104x58, gap 16; title block gap 4; actions 314x40 gap 8.
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  title: { font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { font: "body-small", color: "foreground-secondary", radius: 0 },
  actions: { height: 40, gap: 8, radius: 0 },
  // Toolbar 92:1625: 1104x45, bottom 1px `border`, gap 24; search wrap 260x44 (padding-bottom 8).
  toolbar: {
    width: 1104,
    height: 45,
    gap: 24,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  search: { width: 260, height: 44, padding: [0, 0, 8, 0], radius: 0 },
  // Card 92:1645: 1104x257.
  card: { ...card, width: 1104, height: 257 },
  // Table head 92:1646: 1102x37, `surface-subtle`, padding 10/16, gap 16, Label/Group `foreground-secondary`.
  head: {
    width: 1102,
    height: 37,
    padding: [10, 16, 10, 16],
    gap: 16,
    background: "surface-subtle",
    color: "foreground-secondary",
    font: "label-group",
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Rows 92:1657 / 92:1691 (73 with the stroke) and the last 92:1725 (72): padding 14/16, gap 16.
  row: {
    width: 1102,
    height: 73,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  lastRow: {
    width: 1102,
    height: 72,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 0,
    border: { width: 0, color: "border" },
  },
  hoverRow: { background: "surface-subtle", radius: 0 },
  // Lead 92:1658: 74x40, gap 16 (18px handle + 40px logo).
  lead: { width: 74, height: 40, gap: 16, radius: 0 },
  // Logo 92:1666: 40px `primary`, radius md, Display/Initials M `primary-foreground`.
  initials: {
    width: 40,
    height: 40,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "display-initials-m",
    border: { width: 0, color: "border" },
  },
  // Role 92:1668: 384x37, gap 2; Label/Strong + Label/XSmall `muted-foreground`.
  role: { height: 37, gap: 2, radius: 0 },
  roleTitle: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  roleMeta: { font: "label-xsmall", lineHeight: 16, color: "muted-foreground", radius: 0 },
  period: { width: 220, height: 20, font: "body-small", color: "foreground", radius: 0 },
  present: { color: "brand-foreground", radius: 0 },
  updated: { width: 110, height: 20, font: "label-xsmall", color: "muted-foreground", radius: 0 },
  // Row actions 92:1679: 92x44, gap 4; icon buttons 44, 1px `input`, radius md.
  actionsCell: { width: 92, height: 44, gap: 4, radius: 0 },
  iconButton: {
    width: 44,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  footnote: {
    height: 16,
    gap: 8,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Row menu 116:5653: 210x189, `background`, 1px `border`, radius lg, padding 4, Shadow/md.
  menu: {
    width: 210,
    height: 189,
    padding: [4, 4, 4, 4],
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
    shadow: "md",
  },
} satisfies ComponentFigma;

export const experienceEditorFigma = {
  // Header group 105:4597: 1104x90, gap 12; back link Label/Small `muted-foreground`, gap 4.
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
  basics: { height: 540 },
  content: { height: 736 },
  gallery: { height: 876 },
  sharing: { height: 382 },
  visibility: { height: 190 },
  // Basics rows 100:5208 / 100:5211: 670x68, gap 16; 100:5214: 670x90 (End date with its helper).
  fieldRow: { width: 670, height: 68, gap: 16, radius: 0 },
  // Toggle 100:5217: 670x36, gap 16.
  toggle: { width: 670, height: 36, gap: 16, radius: 0 },
  // Company logo 100:5222: 670x82, dashed 1px `border`, radius lg, padding 14/16, gap 16; 48px logo.
  logoRow: {
    width: 670,
    height: 82,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 10,
    border: { width: 1, color: "border" },
  },
  logo48: {
    width: 48,
    height: 48,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "display-initials-l",
  },
  // Skills chip input 100:5272: padding 8, gap 6, radius md, 1px `input` at rest.
  chipBox: {
    width: 670,
    padding: [8, 8, 8, 8],
    gap: 6,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Detail page URL box 100:5298: 670x44, radius md; prefix `muted`, padding 10/12, right 1px `border`.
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
  // Dropzone 153:1118: 670x87, `surface-subtle`, dashed 1px `border-strong`, radius 12, padding 16, gap 14.
  dropzone: {
    width: 670,
    height: 87,
    padding: [16, 16, 16, 16],
    gap: 14,
    radius: 12,
    border: { width: 1, color: "border-strong" },
    background: "surface-subtle",
  },
  dropIcon: {
    width: 44,
    height: 44,
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
  },
  galleryLabel: { width: 670, height: 20, gap: 8, radius: 0 },
  // Search & sharing two columns 2093:16899: 670x284, gap 24; share card 260 wide, gap 8.
  shareColumns: { width: 670, height: 284, gap: 24, radius: 0 },
  shareCard: { width: 260, gap: 8, radius: 0 },
  ogCard: { width: 260, height: 210, radius: 10, border: { width: 1, color: "border" } },
  ogImage: {
    width: 258,
    height: 150,
    padding: [16, 16, 16, 16],
    gap: 2,
    background: "app-background",
    radius: 0,
  },
  // Danger zone 100:5319: 720x74, 1px `destructive-border`, radius xl, padding 16/20, gap 16.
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
  // Live preview 100:5325: 360x310; header 358x61 padding 16/12/16/16 gap 8; stage `surface-subtle` padding 16.
  preview: { ...card, width: 360, height: 310 },
  previewHeader: {
    width: 358,
    height: 61,
    padding: [16, 12, 16, 16],
    gap: 8,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  deviceToggle: {
    width: 70,
    height: 28,
    padding: [2, 2, 2, 2],
    gap: 2,
    radius: 8,
    background: "muted",
  },
  stage: {
    width: 358,
    height: 209,
    padding: [16, 16, 16, 16],
    background: "surface-subtle",
    radius: 0,
  },
  previewCard: {
    width: 326,
    height: 177,
    padding: [16, 16, 16, 16],
    gap: 8,
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
  },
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
  // Ready to publish 100:5355: 360x208, padding 16, gap 10.
  ready: { ...card, width: 360, height: 208, padding: [16, 16, 16, 16], gap: 10 },
} satisfies ComponentFigma;

export const galleryItemFigma = {
  item: { width: 212, height: 183, gap: 8, radius: 0 },
  thumb: { width: 212, height: 141, radius: 10, border: { width: 1, color: "border" } },
  errorThumb: {
    width: 212,
    height: 141,
    radius: 10,
    border: { width: 1, color: "destructive-border" },
    background: "destructive-subtle",
  },
  caption: {
    width: 212,
    height: 34,
    padding: [0, 10, 0, 10],
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "body-small",
    color: "foreground",
  },
  captionMuted: {
    width: 212,
    height: 34,
    padding: [0, 10, 0, 10],
    radius: 8,
    border: { width: 1, color: "input" },
    background: "surface-subtle",
  },
  order: {
    width: 22,
    height: 22,
    radius: 9999,
    background: "background",
    color: "foreground",
    font: "label-badge-small",
  },
  tileButton: { width: 28, height: 28, radius: 8, background: "background" },
} satisfies ComponentFigma;
