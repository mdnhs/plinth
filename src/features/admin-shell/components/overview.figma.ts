// Figma Admin v2 — Overview `2062:7232` (1440x942), read with the hosted Figma MCP (2026-12-05).
import type { ComponentFigma } from "@/shared/lib/figma-types";

const card = {
  radius: 14,
  border: { width: 1, color: "border" },
  background: "card",
  shadow: "sm",
} as const;

export const overviewFigma = {
  // Page header 90:1135: title block and actions, items-end, gap 16.
  header: { width: 1104, height: 58, gap: 16, radius: 0 },
  headerTitle: { height: 32, font: "heading-admin-page", color: "foreground", radius: 0 },
  headerDescription: { height: 22, font: "body-small", color: "foreground-secondary", radius: 0 },
  headerActions: { width: 307, height: 40, gap: 8, radius: 0 },
  attentionCard: { width: 720, ...card },
  activityCard: { width: 720, ...card },
  // Card header 90:1186 / 90:1264: 52 high (+1px bottom stroke inside), padding 16/20, gap 8.
  cardHeader: {
    width: 718,
    height: 52,
    padding: [16, 20, 16, 20],
    gap: 8,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  cardTitle: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  cardMeta: { height: 16, font: "caption", lineHeight: 16, color: "muted-foreground", radius: 0 },
  // Item 90:1188: padding 14/16/14/20, gap 14; icon tile 90:1189 34x34, padding 8, radius md.
  attentionRow: { width: 718, padding: [14, 16, 14, 20], gap: 14, radius: 0 },
  attentionIcon: { width: 34, height: 34, padding: [8, 8, 8, 8], radius: 8 },
  completenessCard: { width: 360, padding: [20, 20, 20, 20], gap: 16, ...card },
  check: { width: 318, height: 22, gap: 10, radius: 0 },
  checkTodoWrap: { width: 20, height: 20, radius: 0 },
  // Todo 90:1323: r 7.25 circle with a 1.5px `border` stroke (16px outer): an inset shadow, Chrome rounds a 1.5px
  // CSS border down to 1px (asserted with expectInsetBorder).
  checkTodoCircle: { width: 16, height: 16, radius: 9999 },
  quickActionsCard: { width: 360, height: 225, padding: [20, 20, 20, 20], gap: 12, ...card },
  quickAction: {
    width: 155,
    height: 72,
    padding: [12, 12, 12, 12],
    gap: 8,
    radius: 10,
    border: { width: 1, color: "border" },
    background: "background",
    color: "foreground",
    font: "label-small",
    lineHeight: 18,
  },
  quickActionIcon: { width: 20, height: 20, color: "foreground", radius: 0 },
} satisfies ComponentFigma;

/** Offsets in the content area (Figma `Content` 90:1115, x 40 / y 32 = its padding). */
export const overviewOffsets = {
  header: { x: 40, y: 32 },
  headerActions: { x: 40 + 797, y: 32 + 18 },
  attentionCard: { x: 40, y: 266 },
  completenessCard: { x: 40 + 744, y: 266 },
} as const;
