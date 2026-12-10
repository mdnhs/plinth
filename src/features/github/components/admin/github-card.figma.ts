// The admin GitHub card has no Figma node (OD-261): every value below is the Storage card's (`Settings / Storage`
// `2092:16773`, Settings `99:3409`), whose drawn parts the GitHub card reuses as GHB-040 says. Sizes from the node
// index (docs/figma-design/nodes/09-admin-panel.md); padding, gaps, radii and colours as the Storage card renders
// them (SET-040..SET-044). Strict layer only, at 1440 (the 872-wide settings column).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const githubCardFigma = {
  // 2092:16773 (OD-261): 872 wide, radius xl, 1px `border`, `card`, Shadow/sm.
  card: {
    width: 872,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Header 2092:16774 (OD-261): 870x70, padding 16/24, gap 2, bottom stroke.
  header: {
    width: 870,
    height: 70,
    padding: [16, 24, 16, 24],
    gap: 2,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Body 2092:16777 (OD-261): 870 wide, padding 20/24/24, gap 20.
  body: { width: 870, padding: [20, 24, 24, 24], gap: 20, radius: 0 },
  // Connection 2092:16781 (OD-261): 822x62, padding 12/16, gap 12, radius lg, 1px `border`.
  connection: {
    width: 822,
    height: 62,
    padding: [12, 16, 12, 16],
    gap: 12,
    radius: 10,
    border: { width: 1, color: "border" },
  },
  // Stack 2092:16783 (OD-261): Label/Strong `foreground` over Caption `muted-foreground`, 36 high.
  connectionTitle: { font: "label-strong", color: "foreground", radius: 0 },
  connectionMeta: { font: "caption", color: "muted-foreground", radius: 0 },
  // Connected 2092:16786 (OD-261): 24 high, padding 2/10, gap 6, pill, `success-subtle`, Label/XSmall.
  badgeConnected: {
    height: 24,
    padding: [2, 10, 2, 10],
    gap: 6,
    radius: 9999,
    background: "success-subtle",
    color: "brand-foreground",
    font: "label-xsmall",
    lineHeight: 20,
  },
  // The undrawn Not configured and Connection failed badges (OD-261, OD-72): the Connected geometry, muted and
  // destructive fills as the Storage card's.
  badgeMuted: {
    height: 24,
    padding: [2, 10, 2, 10],
    radius: 9999,
    background: "muted",
    color: "muted-foreground",
    font: "label-xsmall",
    lineHeight: 20,
  },
  badgeFailed: {
    height: 24,
    padding: [2, 10, 2, 10],
    radius: 9999,
    background: "destructive-muted",
    color: "destructive",
    font: "label-xsmall",
    lineHeight: 20,
  },
  // Footer 2092:16789 (OD-261): 870x65 (the 40px outline button), `surface-subtle`, top stroke, padding 12/24.
  footer: {
    width: 870,
    height: 65,
    padding: [12, 24, 12, 24],
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "surface-subtle",
  },
  // Button / Test connection 2092:16915 (OD-261, OD-262): outline, 40 high (with its 1px border).
  testButton: {
    height: 40,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    font: "label-small",
    background: "background",
    border: { width: 1, color: "input" },
  },
  // Button / Save storage 2092:16790 (OD-261): primary, 38 high.
  saveButton: {
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    font: "label-small",
    background: "primary",
  },
} satisfies ComponentFigma;
