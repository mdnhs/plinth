// Figma Admin v2 — Messages `95:2162` (Content `95:2307`), Confirm delete `100:4755` (Dialog `100:4871`), Deleted
// `100:4890` (Toast `100:5173`) and Empty `101:4466` (Empty State `101:4471`), read with the hosted Figma MCP
// (2026-12-08). Undrawn parts are compared against the nearest drawn look only (strict layer): a done message, a
// message without a topic, nothing selected, an empty tab (OD-242, OD-243, OD-249).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const messagesAdminFigma = {
  // Content 95:2307: 1104 inside the 40px side padding; header, toolbar and inbox 24 apart.
  content: { width: 1104, gap: 24, radius: 0 },
  // Page header 95:2319: 1104x58, items-end, gap 16; title block gap 4.
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  title: { height: 32, font: "heading-admin-page", color: "foreground", radius: 0 },
  description: { height: 22, font: "body-small", color: "foreground-secondary", radius: 0 },
  // Button / Mark all as read 95:2308: Ghost, 149x38, padding 10/16, gap 8, radius md, 16px tick-02.
  markAll: {
    width: 149,
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "transparent",
    color: "foreground",
    font: "label-small",
  },
  // Toolbar 95:2324: 1104x45, items-end, gap 12, bottom `border`; Tabs 95:2325 812 wide, gap 24; Search wrap 95:2338
  // 280x44 with 8 below the field.
  toolbar: {
    width: 1104,
    height: 45,
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  tabs: { width: 812, gap: 24, radius: 0 },
  searchWrap: { width: 280, height: 44, padding: [0, 0, 8, 0], radius: 0 },
  // Inbox 95:2344: 1104x640, radius xl, 1px `border`, `card`, Shadow/sm.
  inbox: {
    width: 1104,
    height: 640,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // List pane 95:2345: 380 wide (the right stroke inside), 638 high.
  listPane: {
    width: 380,
    height: 638,
    radius: 0,
    border: { width: [0, 1, 0, 0], color: "border" },
  },
  // Message / Sample sender A 95:2346 (unread, selected): 379x100, padding 14/16, gap 12, bottom `border`,
  // `brand-subtle`; the Selected bar 95:2347 3px `brand`.
  rowSelected: {
    width: 379,
    height: 100,
    padding: [14, 16, 14, 16],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
    background: "brand-subtle",
  },
  // Message / Sample sender B 95:2358 (unread): 379x100; C 95:2369 and D 95:2379 (read): 379x99.
  rowUnread: {
    width: 379,
    height: 100,
    padding: [14, 16, 14, 16],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
    background: "transparent",
  },
  rowRead: {
    width: 379,
    height: 99,
    padding: [14, 16, 14, 16],
    gap: 12,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
    background: "transparent",
  },
  selectedBar: { width: 3, height: 99, radius: 0, background: "brand" },
  // Avatar 116:5619: 36, the 32 initials style (Label/Badge 12 Bold, 16 line).
  rowAvatar: { width: 36, height: 36, radius: 9999, font: "label-badge", color: "foreground" },
  // Stack 95:2350: 299 wide, gap 4; Top 95:2351 299x19 (read 18), gap 8.
  rowStack: { width: 299, gap: 4, radius: 0 },
  rowTopUnread: { width: 299, height: 19, gap: 8, radius: 0 },
  rowTopRead: { width: 299, height: 18, gap: 8, radius: 0 },
  nameUnread: { font: "label-strong", lineHeight: 19, color: "foreground", radius: 0 },
  nameRead: { font: "label-small", lineHeight: 18, color: "muted-foreground", radius: 0 },
  timeUnread: { height: 16, font: "caption", lineHeight: 16, color: "foreground", radius: 0 },
  timeRead: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  dot: { width: 8, height: 8, radius: 9999, background: "brand" },
  lineUnread: { width: 299, height: 22, font: "body-small", color: "foreground", radius: 0 },
  lineRead: { width: 299, height: 22, font: "body-small", color: "muted-foreground", radius: 0 },
  // Tag 95:2356: 22 high, padding 2/6, radius xs, 1px `border`, Caption `muted-foreground`.
  tag: {
    height: 22,
    padding: [2, 6, 2, 6],
    radius: 4,
    border: { width: 1, color: "border" },
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
  },
  // Detail pane 95:2389: 722x638.
  detailPane: { width: 722, height: 638, radius: 0 },
  // Detail header 95:2390: 722x85, padding 18/16/18/24, gap 14, bottom `border`.
  detailHeader: {
    width: 722,
    height: 85,
    padding: [18, 16, 18, 24],
    gap: 14,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Avatar 116:5627: 44, the 40 initials style (Label/Strong).
  detailAvatar: { width: 44, height: 44, radius: 9999, font: "label-strong", color: "foreground" },
  who: { gap: 2, radius: 0 },
  // 95:2395 Heading/H3 (a 24px line box).
  detailName: { height: 24, font: "heading-h3", lineHeight: 24, color: "foreground", radius: 0 },
  detailEmail: { height: 22, font: "body-small", color: "muted-foreground", radius: 0 },
  copyIcon: { width: 14, height: 14, radius: 4, color: "foreground" },
  // Button / Mark as done 95:2404: Outline 139x40, padding 10/16, gap 8, radius md, 1px `input`.
  markDone: {
    width: 139,
    height: 40,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
    font: "label-small",
  },
  // Icon button / Delete 95:2414: 44x44, radius md, 1px `input`, 22px delete-02.
  deleteButton: {
    width: 44,
    height: 44,
    radius: 8,
    border: { width: 1, color: "input" },
    background: "background",
    color: "foreground",
  },
  // Body 95:2421: padding 20/24, gap 20.
  body: { width: 722, padding: [20, 24, 20, 24], gap: 20, radius: 0 },
  // Meta 95:2422: 36 high, gap 32; each column gap 2 (Label/Group key, Label/Small value).
  meta: { height: 36, gap: 32, radius: 0 },
  metaKey: {
    height: 16,
    font: "label-group",
    lineHeight: 16,
    color: "foreground-secondary",
    radius: 0,
  },
  metaValue: { height: 18, font: "label-small", lineHeight: 18, color: "foreground", radius: 0 },
  // Message 95:2435: 674x77, `muted`, radius xl, padding 16/20/18/20, gap 8.
  messageCard: {
    width: 674,
    height: 77,
    padding: [16, 20, 18, 20],
    gap: 8,
    radius: 14,
    background: "muted",
  },
  messageText: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  // Reply composer 95:2438: 674x220, radius xl, 1px `input`, `background`.
  composer: {
    width: 674,
    height: 220,
    radius: 14,
    border: { width: 1, color: "input" },
    background: "background",
  },
  // To 95:2439: 672x39, padding 10/16, gap 8, bottom `border`.
  composerTo: {
    width: 672,
    height: 39,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  // Text area 95:2444: 672x120, padding 12/16, Body/Small.
  composerText: {
    width: 672,
    height: 120,
    padding: [12, 16, 12, 16],
    radius: 0,
    font: "body-small",
    color: "foreground",
  },
  // Composer footer 95:2446: 672x59, `surface-subtle`, top `border`, padding 10/12, gap 8.
  composerFooter: {
    width: 672,
    height: 59,
    padding: [10, 12, 10, 12],
    gap: 8,
    radius: 0,
    border: { width: [1, 0, 0, 0], color: "border" },
    background: "surface-subtle",
  },
  // Quick reply 95:2449: 26 high, padding 4/8, radius full, 1px `border`, Caption `foreground`.
  quickReply: {
    height: 26,
    padding: [4, 8, 4, 8],
    radius: 9999,
    border: { width: 1, color: "border" },
    font: "caption",
    lineHeight: 16,
    color: "foreground",
  },
  // The one action (OD-244): the Primary look of Button / Send reply 95:2464 (38 high, padding 10/16, gap 8).
  openInMail: {
    height: 38,
    padding: [10, 16, 10, 16],
    gap: 8,
    radius: 8,
    background: "primary",
    color: "primary-foreground",
    font: "label-small",
  },
  // Hint 95:2476: 16 high, gap 6, 14px alert-circle, Caption `muted-foreground`.
  hint: {
    height: 16,
    gap: 6,
    font: "caption",
    lineHeight: 16,
    color: "muted-foreground",
    radius: 0,
  },
  // Undrawn (OD-243): the "Select a message to read it." line, Body/Small `muted-foreground`, centred.
  nothingSelected: { font: "body-small", color: "muted-foreground", radius: 0 },
  // Empty State 101:4471: 520x283 (the shared Empty State `87:904`).
  empty: { width: 520, height: 283, padding: [48, 24, 48, 24], gap: 12, radius: 0 },
} satisfies ComponentFigma;
