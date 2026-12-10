// The Pages admin (PGS-030..PGS-037, PGS-050, PGS-051, PGS-101) is not drawn in the admin Figma (OD-209): every
// screen is compared with the strict layer against the nearest drawn look, read with the hosted Figma MCP
// (2026-12-08): the Education list card `97:3152` (rows `97:3153`), the Settings card `99:3570`, the Edit project page
// `163:6719` (cards `163:6740`.., right column 360), the Save Bar `87:837`, the mobile Experience list `108:5117` and
// editor `109:4940`, the mobile Settings links row `109:5477`. The SEO Pages card rows `2089:16633` (About) and
// `2089:16736` (Privacy policy) are drawn: strict and visual.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const card = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
  shadow: "sm",
} as const;

const mobileCard = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
} as const;

export const pagesListFigma = {
  // Page header (the `97:3147` look): Admin H1 and Body/Small `foreground-secondary`, gap 4.
  title: { font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { font: "body-small", color: "foreground-secondary", radius: 0 },
  // Card / Education list `97:3152`: 1104 wide at 1440, radius xl, 1px `border`, `card`, Shadow/sm.
  card: { ...card, width: 1104 },
  // Row `97:3153`: 1102 wide, padding 16, gap 16, `surface-subtle`.
  row: { width: 1102, padding: [16, 16, 16, 16], gap: 16, radius: 0, background: "surface-subtle" },
  // Icon wrap `97:3161`: 40x40, padding 10, radius md, `muted`; 20px icon in `foreground`.
  iconTile: {
    width: 40,
    height: 40,
    padding: [10, 10, 10, 10],
    radius: 8,
    background: "muted",
    color: "foreground",
  },
  // Stack `97:3166`: gap 2; the name Label/Strong `foreground`; the path Mono/Small `muted-foreground`.
  text: { gap: 2, radius: 0 },
  name: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  path: { font: "mono-small", lineHeight: 16, color: "muted-foreground", radius: 0 },
  updated: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Badge / Status `74:679`: 22 high, radius full.
  badge: { height: 22, radius: 9999 },
  // Edit (the SEO row's `2089:16655` look): 32x32, 1px `input`, radius md, `background`.
  edit: {
    width: 32,
    height: 32,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
} satisfies ComponentFigma;

/** The Footer card in the Settings card look `99:3570` (1104 wide here: the Pages column). */
export const pagesFooterFigma = {
  card: { ...card, width: 1104 },
  // Header `99:3571`: 70 high, padding 16/24, gap 2, bottom stroke; H4 title, Caption description.
  header: {
    width: 1102,
    height: 70,
    padding: [16, 24, 16, 24],
    gap: 2,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  description: {
    height: 16,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Body `99:3574`: padding 20/24/24, gap 20.
  body: { width: 1102, padding: [20, 24, 24, 24], gap: 20, radius: 0 },
  // Footer `105:4610`: 63 high, `surface-subtle`, top stroke, padding 12/24.
  footer: {
    width: 1102,
    height: 63,
    padding: [12, 24, 12, 24],
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "surface-subtle",
  },
} satisfies ComponentFigma;

/** The page editor in the Edit project look `163:6719` (1440). */
export const pageEditorFigma = {
  // Header group `163:6724`: 1104 wide, gap 12; back link Label/Small `muted-foreground` (radius 4: our focus ring).
  headerGroup: { width: 1104, gap: 12, radius: 0 },
  backLink: { height: 18, gap: 4, font: "label-small", color: "muted-foreground", radius: 4 },
  pageTitle: { height: 32, font: "heading-admin-page", color: "foreground", radius: 0 },
  // Left column cards `163:6740`..: 720 wide; card headers padding 16/24 (70 with a Caption, 52 title only).
  mainCard: { ...card, width: 720 },
  header: {
    width: 718,
    height: 52,
    padding: [16, 24, 16, 24],
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  headerCaption: {
    width: 718,
    height: 70,
    padding: [16, 24, 16, 24],
    gap: 2,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  body: { width: 718, padding: [20, 24, 24, 24], gap: 20, radius: 0 },
  // Right column `163:6886`: 360 wide (the Visibility card `100:5305` look).
  sideCard: { ...card, width: 360 },
  sideHeader: {
    width: 358,
    height: 52,
    padding: [16, 24, 16, 24],
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  sideBody: { width: 358, padding: [20, 24, 24, 24], gap: 20, radius: 0 },
  // Toggle `163:6753`: gap 16 (36 high with a one-line caption).
  toggle: { gap: 16, radius: 0 },
  // The shared Admin / Save Bar `87:730`.
  saveBar: {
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

/** Mobile (390): the `108:5117` list cards, the `109:4940` editor cards and action bar, the `109:5477` row. */
export const pagesMobileFigma = {
  // Card `108:5173` look: 358 wide, padding 14/8/14/14, gap 12 (the top row's gap), radius xl, no shadow.
  listCard: { ...mobileCard, width: 358, padding: [14, 8, 14, 14], gap: 12 },
  // The Footer card and the editor cards: 358 wide, radius xl, 1px `border`, `card`, no shadow.
  card: { ...mobileCard, width: 358 },
  // Admin / Mobile Action Bar `109:4927`: padding 12/16/30, gap 10, top stroke, Shadow/top. 107 high here, not
  // 109: one 38-high Primary "Save changes" (Save publishes) instead of the drawn 40-high Outline + Primary row.
  actionBar: {
    width: 390,
    height: 107,
    padding: [12, 16, 30, 16],
    gap: 10,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "background",
    shadow: "top",
  },
  // Settings link row (the `109:5477` look): at least 44 high, padding 12/16, gap 12, Label/Strong `foreground`.
  siteRow: {
    padding: [12, 16, 12, 16],
    gap: 12,
    font: "label-strong",
    color: "foreground",
    radius: 0,
  },
} satisfies ComponentFigma;

/** SEO Pages card rows `2089:16633` (About) and `2089:16736` (Privacy policy). */
export const seoPageRowFigma = {
  // 1102x62: padding 12/24, gap 16, bottom 1px `border`.
  row: { width: 1102, height: 62, radius: 0, border: { width: [0, 0, 1, 0], color: "border" } },
  label: { font: "label-strong", color: "foreground", radius: 0 },
  path: { font: "mono-small", color: "muted-foreground", radius: 0 },
  // Length `2089:16638`: 150 wide, gap 5; Mono/Small count; Track 96x4 `muted`, radius full.
  length: { width: 150, gap: 5, radius: 0 },
  count: { font: "mono-small", color: "muted-foreground", radius: 0 },
  track: { width: 96, height: 4, radius: 9999, background: "muted" },
  // Fill: `success`, 66 / 83 (About), 35 / 38 (Privacy policy) of 96.
  fill: { height: 4, radius: 9999, background: "success" },
  // Status `2089:16648`: padding 3/8, gap 6, radius full; Good `success-subtle` / `success-strong`, Hidden `muted`.
  good: {
    width: 57,
    height: 20,
    padding: [3, 8, 3, 8],
    gap: 6,
    radius: 9999,
    background: "success-subtle",
    color: "success-strong",
    font: "label-badge-small",
    lineHeight: 14,
  },
  hidden: {
    width: 134,
    height: 20,
    padding: [3, 8, 3, 8],
    gap: 6,
    radius: 9999,
    background: "muted",
    color: "muted-foreground",
    font: "label-badge-small",
    lineHeight: 14,
  },
  // Edit `2089:16655`: 32x32, 1px `input`, radius md, `background`.
  edit: {
    width: 32,
    height: 32,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
} satisfies ComponentFigma;

/** The fill widths of the drawn rows (round(count / max x 96)). */
export const SEO_ROW_FILLS = {
  about: { title: 66, description: 83 },
  privacy: { title: 35, description: 38 },
} as const;
