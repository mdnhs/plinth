// Figma Mobile — Messages `2062:13711` (content `109:5175`) and Mobile — Message detail `109:5263`, read with the
// hosted Figma MCP (2026-12-08). Undrawn parts (strict only, nearest drawn look): the delete bottom sheet, the topic
// picker sheet, the empty state in the card look, the Undo toast above the tab bar.
import type { ComponentFigma } from "@/shared/lib/figma-types";

const card = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
} as const;

export const mobileMessagesFigma = {
  // Content 109:5175: the list column, gap 16 (358 inside the 16px page padding).
  list: { width: 358, gap: 16, radius: 0 },
  // Search 109:5209: 358x44, padding 10/12, gap 8, radius xl, 1px `border`, `card`; 18px search-01, Body/Small.
  search: { width: 358, height: 44, padding: [10, 12, 10, 12], gap: 8, ...card },
  searchInput: { height: 22, font: "body-small", color: "foreground", radius: 0 },
  // Message list 109:5221: 358 wide, radius xl, 1px `border`, `card`.
  card: { width: 358, ...card },
  // Message / Sample sender A 109:5222: 356x100, padding 14, gap 12, bottom `border`; B 109:5233 is the last (121,
  // its first line wraps to two, no stroke).
  row: { width: 356, height: 100, padding: [14, 14, 14, 14], gap: 12, radius: 0 },
  rowLast: { width: 356, height: 121, padding: [14, 14, 14, 14], gap: 12, radius: 0 },
  // Avatar 116:5647: 44, the 40 text style (Label/Strong).
  avatar: { width: 44, height: 44, radius: 9999, font: "label-strong", color: "foreground" },
  nameUnread: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  line: { font: "body-small", color: "foreground", radius: 0 },
  // Hint 109:5244: 358x16, padding 0/4, gap 6, Caption `muted-foreground`.
  hint: {
    width: 358,
    height: 16,
    padding: [0, 4, 0, 4],
    gap: 6,
    radius: 0,
    color: "muted-foreground",
  },
  // Content 109:5277: gap 16.
  detail: { width: 358, gap: 16, radius: 0 },
  // Sender 109:5281: 358x52, gap 12; Avatar 116:5651 52 (the 48 text style).
  sender: { width: 358, height: 52, gap: 12, radius: 0 },
  senderAvatar: { width: 52, height: 52, radius: 9999, font: "label-strong", color: "foreground" },
  senderName: { height: 24, font: "heading-h3", lineHeight: 24, color: "foreground", radius: 0 },
  senderEmail: { height: 22, font: "body-small", color: "muted-foreground", radius: 0 },
  // Meta 109:5295: 358x26, gap 8; Chip 109:5296 26 high, padding 4/10, radius full, 1px `border`, `card`, Caption.
  meta: { width: 358, height: 26, gap: 8, radius: 0 },
  chip: {
    height: 26,
    padding: [4, 10, 4, 10],
    radius: 9999,
    border: { width: 1, color: "border" },
    background: "card",
    font: "caption",
    lineHeight: 16,
    color: "foreground",
  },
  // Message 109:5302: 358x73, padding 14/16/16/16, gap 6, radius xl, 1px `border`, `card`.
  message: { width: 358, height: 73, padding: [14, 16, 16, 16], gap: 6, ...card },
  messageText: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  // Actions 109:5305: 358x44, gap 8; each 175x44, padding 12/0, gap 8, radius xl, 1px `border`, `card`, Label/Small.
  actions: { width: 358, height: 44, gap: 8, radius: 0 },
  action: {
    width: 175,
    height: 44,
    gap: 8,
    ...card,
    font: "label-small",
    lineHeight: 18,
    color: "foreground",
  },
  // Composer 109:5250: 390x135, padding 10/12/30/12, gap 10, top `border`, `background`.
  composer: {
    width: 390,
    height: 135,
    padding: [10, 12, 30, 12],
    gap: 10,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "background",
  },
  // Quick reply 109:5252: 38 high, padding 10/12, radius full, 1px `border`, Caption `foreground`.
  quickReply: {
    height: 38,
    padding: [10, 12, 10, 12],
    radius: 9999,
    border: { width: 1, color: "border" },
    font: "caption",
    lineHeight: 16,
    color: "foreground",
  },
  // Field 109:5257: 314x46, padding 12/16, radius 2xl, `muted`, Body/Small; Send 109:5259 44, radius full, `primary`.
  field: {
    width: 314,
    height: 46,
    padding: [12, 16, 12, 16],
    radius: 16,
    background: "muted",
    font: "body-small",
  },
  send: { width: 44, height: 44, radius: 9999, background: "primary", color: "primary-foreground" },
} satisfies ComponentFigma;
