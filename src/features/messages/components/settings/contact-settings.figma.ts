// Figma Settings `99:3409`: the sub-nav item "Contact form" `99:3563` (in `99:3558`) and the card `Settings / Contact
// form` `99:3684` (872x352), read with the hosted Figma MCP (2026-12-08). Not rendered: the "Email me for every new
// message" and "Auto-reply to the sender" switches (OD-245). Undrawn (strict layer against the nearest drawn look):
// "Accept messages", "Quick replies", "Delete done messages after" and the "Let's Talk & contact page" card (the
// Settings card look `99:3570`, OD-241).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const contactSettingsFigma = {
  // 99:3684: 872 wide, radius xl, 1px `border`, `card`, Shadow/sm.
  card: {
    width: 872,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Header 99:3685: 870x70, padding 16/24, gap 2, bottom `border`; H4 title and Caption description.
  header: {
    width: 870,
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
  // Body 99:3688: padding 20/24/24/24, gap 20.
  body: { width: 870, padding: [20, 24, 24, 24], gap: 20, radius: 0 },
  // Toggle / Spam protection 99:3695: 822x36, gap 16; Stack 99:3696 gap 2 (Label/Small over Caption).
  toggle: { width: 822, height: 36, gap: 16, radius: 0 },
  toggleTitle: { height: 18, font: "label-small", lineHeight: 18, color: "foreground", radius: 0 },
  toggleHelper: {
    height: 16,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Field / Topics 99:3707: gap 6; Chip input 99:3709: padding 8, gap 6, radius md, 1px `input`, `background`.
  chipBox: {
    width: 822,
    padding: [8, 8, 8, 8],
    gap: 6,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // Settings sub-nav item 99:3563 (rest): padding 8/12, radius md, Label/Small `muted-foreground`.
  subNavItem: {
    padding: [8, 12, 8, 12],
    radius: 8,
    font: "label-small",
    color: "muted-foreground",
    background: "transparent",
  },
} satisfies ComponentFigma;
