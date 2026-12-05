// Figma Mobile — Experience `108:5117`, · Actions (sheet) `108:5227` (sheet `108:5278`), Mobile — Edit experience
// `109:4940`, · Gallery `2062:13710` and the mobile Content row `108:4934`, read with the hosted Figma MCP
// (get_design_context, get_screenshot; 2026-12-05). Sizes at 390x844.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const mobileCard = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
} as const;

export const mobileListFigma = {
  // App bar trailing `I108:5118;107:4773`: a 40px round button with the 22px plus-sign.
  appBarAction: { width: 40, height: 40, radius: 9999 },
  // Content `108:5131`: padding 16/16/24, gap 16. Filter `116:5446`: Segmented Control 358x40.
  filter: {
    width: 358,
    height: 40,
    padding: [4, 4, 4, 4],
    gap: 2,
    radius: 10,
    background: "muted",
  },
  // Card `108:5173`: 358x106, padding 14/8/14/14, gap 10, radius xl, 1px `border`, `card`, no shadow.
  card: { ...mobileCard, width: 358, height: 106, padding: [14, 8, 14, 14], gap: 10 },
  top: { width: 334, height: 44, gap: 12, radius: 0 },
  logo: {
    width: 44,
    height: 44,
    radius: 10,
    background: "primary",
    color: "primary-foreground",
    font: "display-initials-m",
  },
  role: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  company: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  more: { width: 40, height: 40, radius: 9999 },
  // Bottom `108:5183`: 334x22, padding-left 56, gap 8; period Caption `foreground`, "Present" `brand-foreground`.
  bottom: { width: 334, height: 22, padding: [0, 0, 0, 56], gap: 8, radius: 0 },
  period: { font: "caption", lineHeight: 16, color: "foreground", radius: 0 },
  present: { color: "brand-foreground" },
  // Hint `108:5218`: 186x16, padding-left 4, gap 6, 16px drag-drop-vertical, Caption `muted-foreground`.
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

export const actionsSheetFigma = {
  // Bottom sheet `108:5278`: 390x367, `background`, radius 20 on the top corners, padding 8/12/34, Shadow/top.
  content: {
    width: 390,
    height: 367,
    padding: [8, 12, 34, 12],
    gap: 0,
    radius: [20, 20, 0, 0],
    border: { width: 0, color: "border" },
    background: "background",
    shadow: "top",
  },
  // Grabber `108:5279` 366x17: padding 2/0/10; Handle 36x5 `border`, radius xs.
  grabber: { width: 366, height: 17, padding: [2, 0, 10, 0], radius: 0 },
  handle: { width: 36, height: 5, radius: 4, background: "border" },
  // Title `108:5281` 366x45: padding 0/8/8, gap 2.
  header: { width: 366, height: 45, padding: [0, 8, 8, 8], gap: 2, radius: 0 },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  subtitle: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Items `108:5284`.. 366x50: padding 14/12, gap 14, radius xl, 22px icon, Label/Nav.
  item: {
    width: 366,
    height: 50,
    padding: [14, 12, 14, 12],
    gap: 14,
    radius: 14,
    font: "label-nav",
    color: "foreground",
    background: "transparent",
  },
  destructive: {
    width: 366,
    height: 50,
    padding: [14, 12, 14, 12],
    gap: 14,
    radius: 14,
    font: "label-nav",
    color: "destructive",
  },
  // Sep `108:5311` 366x13: padding 6/8 around the 1px `border` line.
  separator: { width: 366, height: 13, padding: [6, 8, 6, 8], radius: 0 },
} satisfies ComponentFigma;

export const mobileEditFigma = {
  // Status `109:4957`: 22 high, padding-left 4, gap 8; Caption `muted-foreground`.
  status: { height: 22, padding: [0, 0, 0, 4], gap: 8, radius: 0 },
  statusText: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Label / Basics `109:4962`: 358x16, padding 0/4, Label/Group `foreground-secondary`.
  label: { width: 358, height: 16, padding: [0, 4, 0, 4], radius: 0 },
  labelText: { font: "label-group", lineHeight: 16, color: "foreground-secondary", radius: 0 },
  // Card / Basics `109:4964`: 358x322, padding 16, gap 16, radius xl, 1px `border`, `card`, no shadow.
  basics: { ...mobileCard, width: 358, height: 322, padding: [16, 16, 16, 16], gap: 16 },
  field: { width: 324, height: 68, gap: 6, radius: 0 },
  // Dates `109:4993`: 324x68, gap 10; Start and End 157 wide.
  dates: { width: 324, height: 68, gap: 10, radius: 0 },
  dateField: { width: 157, height: 68, gap: 6, radius: 0 },
  // Toggle / Current `109:5031`: 324x36, gap 12.
  toggle: { width: 324, height: 36, gap: 12, radius: 0 },
  // Card / Summary `109:5039`: 358x183, padding 16.
  summary: { ...mobileCard, width: 358, height: 183, padding: [16, 16, 16, 16], gap: 16 },
  // Admin / Mobile Action Bar `109:4927`: 390x109, padding 12/16/30, gap 10, top 1px `border`, Shadow/top.
  actionBar: {
    width: 390,
    height: 109,
    padding: [12, 16, 30, 16],
    gap: 10,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "background",
    shadow: "top",
  },
  // App bar trailing (eye) `I109:4941;107:4773`.
  appBarAction: { width: 40, height: 40, radius: 9999 },
} satisfies ComponentFigma;

export const mobileGalleryFigma = {
  // Card / Gallery `154:219`: 358 wide, padding 16, gap 14, radius 14.
  card: { ...mobileCard, width: 358, padding: [16, 16, 16, 16], gap: 14 },
  // Add photos `154:220`: 324x66, padding 12/14, gap 12, radius 12, dashed `border-strong`, `surface-subtle`.
  add: {
    width: 324,
    height: 66,
    padding: [12, 14, 12, 14],
    gap: 12,
    radius: 12,
    border: { width: 1, color: "border-strong" },
    background: "surface-subtle",
  },
  addIcon: {
    width: 40,
    height: 40,
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
  },
  addTitle: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  addCaption: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  hint: { font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Grid (2 col) `154:229`: 324 wide, gaps 14 (rows) / 12 (columns); items 155x183 (thumb 141, caption 34, gap 8).
  item: { width: 155, height: 183, gap: 8, radius: 0 },
  thumb: { width: 155, height: 141, radius: 10, border: { width: 1, color: "border" } },
  caption: {
    width: 155,
    height: 34,
    padding: [0, 10, 0, 10],
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    font: "body-small",
    color: "foreground",
  },
  // Drop placeholder `154:417`: 155x146, radius 10, 1.5px dashed `accent-500` (checked against the CSS variable),
  // `brand-subtle`, "Drop here" Label/Small `brand-foreground`.
  drop: {
    width: 155,
    height: 146,
    radius: 10,
    background: "brand-subtle",
    color: "brand-foreground",
    font: "label-small",
  },
} satisfies ComponentFigma;

export const contentRowFigma = {
  // Row / Experience `108:4934`: 356x62, padding 12/12/12/14, gap 12, bottom 1px `border`.
  row: {
    width: 356,
    height: 62,
    padding: [12, 12, 12, 14],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Icon wrap `108:4935`: 36x36, padding 8, radius lg, `muted`.
  icon: { width: 36, height: 36, padding: [8, 8, 8, 8], radius: 10, background: "muted" },
  // Count `108:4940`: 20 high, padding 2/8, full radius, `muted`, Label/XSmall `muted-foreground`.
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
