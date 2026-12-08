// Figma values of the public 404 row, read with the hosted get_design_context + get_metadata (2026-12-07): 1920
// `63:1069` (inner `63:1070`, numeral `63:1071`, title `63:1072`, body `63:1073`, actions `63:1074`, Back home
// `63:1075`, Contact me `63:1080`), 1440 `2019:3240`, 768 `73:1385`, 390 `65:4951`. Undrawn (strict only): Dark and
// the violet accent (OD-221), the single Back home without a contact link (PGS-064).
import type { ComponentFigma } from "@/shared/lib/figma-types";
import type { Width } from "./site-footer.figma";

const columnOf = (w: Width) => (w >= 1440 ? 896 : w);

/** The 404 row at one width (PGS-070, PGS-071). */
export function notFoundFigma(w: Width) {
  const desktop = w >= 1440;
  const mobile = w === 390;
  return {
    row: { width: w, height: desktop ? 562 : w === 768 ? 544 : 515 },
    inner: {
      width: columnOf(w),
      height: desktop ? 562 : w === 768 ? 544 : 515,
      padding: [96, mobile ? 20 : 32, 112, mobile ? 20 : 32],
      gap: 16,
      background: "background",
      radius: 0,
      ...(desktop
        ? {
            border: {
              width: [0, 1, 0, 1] as [number, number, number, number],
              color: "border" as const,
            },
          }
        : {}),
    },
    numeral: {
      height: desktop ? 194 : w === 768 ? 176 : 123,
      lineHeight: desktop ? 194 : w === 768 ? 176 : 123,
      font: desktop
        ? "display-404-desktop"
        : w === 768
          ? "display-404-tablet"
          : "display-404-mobile",
    },
    title: { height: 36, color: "foreground", font: "heading-h2", lineHeight: 36 },
    body: {
      height: mobile ? 48 : 24,
      color: "foreground-secondary",
      font: "body-default",
    },
    actions: { height: 52, padding: [12, 0, 0, 0], gap: 8 },
    backHome: {
      height: 38,
      padding: [10, 16, 10, 16],
      gap: 8,
      radius: 8,
      background: "primary",
      color: "primary-foreground",
      font: "label-small",
    },
  } satisfies ComponentFigma;
}

/** Offsets in the 404 inner column (metadata): the numeral, title and body tops. */
export function notFoundOffsets(w: Width) {
  if (w === 390) return { numeral: 96, title: 235, body: 287, actions: 351 };
  if (w === 768) return { numeral: 96, title: 288, body: 340, actions: 380 };
  return { numeral: 96, title: 306, body: 358, actions: 398 };
}

/** The admin 404 (PGS-075, undrawn): the `101:4488` stage around the Empty State `87:904`. */
export const adminNotFoundFigma = {
  stage: {
    padding: [24, 24, 24, 24],
    radius: 14,
    background: "background",
    border: { width: 1, color: "border" },
  },
  icon: { width: 48, height: 48, padding: [12, 12, 12, 12], radius: 14, background: "muted" },
  title: { color: "foreground", font: "heading-h4", lineHeight: 19 },
  description: { color: "foreground-secondary", font: "body-small" },
} satisfies ComponentFigma;
