// Figma Admin v2 — Profile & hero `96:2488` (1440x1912), read with the hosted Figma MCP (2026-12-05).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export const profileEditorFigma = {
  card: {
    width: 720,
    radius: 14,
    border: { width: 1, color: "border" },
    background: "card",
    shadow: "sm",
  },
  // Card header 96:2650 (title only, 52 high) and 96:2764 / 96:2776 (title + Caption, 70 high): padding 16/24.
  headerTitleOnly: {
    width: 718,
    height: 52,
    padding: [16, 24, 16, 24],
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  header: {
    width: 718,
    height: 70,
    padding: [16, 24, 16, 24],
    gap: 2,
    radius: 0,
    border: { width: [0, 0, 1, 0], color: "border" },
  },
  title: { height: 19, font: "heading-h4", lineHeight: 19, color: "foreground", radius: 0 },
  // Body 96:2652 / 96:2767 / 96:2779: padding 20/24/24, gap 20.
  body: { width: 718, padding: [20, 24, 24, 24], gap: 20, radius: 0 },
  // Photo 96:2653: 670x72, gap 16, the 72px avatar.
  photoRow: { width: 670, height: 72, gap: 16, radius: 0 },
  // Status badge 96:2747: 670x104, padding 14/16, gap 16, 1px `border`, radius lg.
  statusBox: {
    width: 670,
    height: 104,
    padding: [14, 16, 14, 16],
    gap: 16,
    radius: 10,
    border: { width: 1, color: "border" },
  },
  statusOptions: { width: 170, height: 50, gap: 10, radius: 0 },
  // Badge preview 96:2750: 28 high, padding 4/10, gap 6, Label/Small `brand-foreground`.
  badgePreview: {
    height: 28,
    padding: [4, 10, 4, 10],
    gap: 6,
    radius: 9999,
    border: { width: 1, color: "brand-border" },
    background: "brand-subtle",
    color: "brand-foreground",
    font: "label-small",
    lineHeight: 18,
  },
  // Resume file 96:2807: 670x66, padding 12/14, gap 14, 1px `border`, radius lg; 36px `destructive-muted` tile.
  resumeRow: {
    width: 670,
    height: 66,
    padding: [12, 14, 12, 14],
    gap: 14,
    radius: 10,
    border: { width: 1, color: "border" },
  },
  resumeTile: {
    width: 36,
    height: 36,
    radius: 8,
    background: "destructive-muted",
    color: "destructive",
  },
} satisfies ComponentFigma;
