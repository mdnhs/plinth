// Figma values of the public Let's Talk section, read with the hosted get_design_context + get_metadata (2026-12-08).
// Rows (divider + header + content): 1920 `55:361`/`54:3753`/`54:3755`, 1440 `2019:2553`/`2019:2554`/`2019:2557`,
// 768 `65:4137`/`65:4138`/`65:4141`, 390 `65:2241`/`65:2242`/`65:2245`. The content is the same on the Contact page
// (`2022:2991` at 1440). Form states: `37:231` (step 2 `37:246`, error `38:232`, step 3 `37:233`, sending `60:378`,
// success `60:402`).
import type { ComponentFigma } from "@/shared/lib/figma-types";

export type Width = 1920 | 1440 | 768 | 390;
const columnOf = (w: Width) => (w >= 1440 ? 896 : w);
const padX = (w: Width) => (w === 390 ? 20 : 32);
const sideBorder = (w: Width) =>
  w >= 1440
    ? {
        border: {
          width: [0, 1, 0, 1] as [number, number, number, number],
          color: "border" as const,
        },
      }
    : {};
/** The content's width: 830 from 1440 (894 - 64), 704 at 768, 350 at 390. */
export const letsTalkContentWidth = (w: Width) => columnOf(w) - 2 * padX(w) - (w >= 1440 ? 2 : 0);
/** Direct inbox: 134 from 1440 (email 70), 117 at 768 (email 53), 144 at 390 (email row 40, availability stacked). */
const inboxOf = (w: Width) => (w >= 1440 ? 134 : w === 768 ? 117 : 144);
/** Connect: one row of four (62), two rows of two at 390 (100). */
const connectOf = (w: Width) => (w === 390 ? 100 : 62);

/** The home Let's Talk section at one width (MSG-071), with the drawn sample (`e2e/fixtures/contact/public.ts`). */
export function letsTalkSectionFigma(w: Width) {
  const col = columnOf(w);
  const content = letsTalkContentWidth(w);
  return {
    headerRow: {
      width: w,
      height: w === 390 ? 126 : 111,
      border: { width: [0, 0, 1, 0], color: "border" },
    },
    headerInner: { width: col, background: "background", ...sideBorder(w) },
    title:
      w === 390
        ? { color: "foreground", lineHeight: 29 }
        : { color: "foreground", font: "heading-h2" },
    subtitle: { color: "foreground-secondary", font: "body-small" },
    contentInner: {
      width: col,
      height: 32 + inboxOf(w) + 28 + 1 + 28 + 129 + 28 + connectOf(w) + 48,
      padding: [0, padX(w), 48, padX(w)],
      background: "background",
      ...sideBorder(w),
    },
    content: { width: content, padding: [32, 0, 0, 0], gap: 28 },
    inbox: { width: content, height: inboxOf(w), gap: w === 390 ? 16 : 10 },
    eyebrow: { height: 14, color: "muted-foreground", font: "mono-eyebrow" },
    email: {
      color: "foreground",
      font:
        w >= 1440
          ? "display-email-desktop"
          : w === 768
            ? "display-email-tablet"
            : "display-email-mobile",
    },
    copy: {
      width: 90,
      height: 40,
      radius: 8,
      padding: [10, 16, 10, 16],
      border: { width: 1, color: "input" },
      background: "background",
    },
    replyTime: {
      height: 30,
      padding: [6, 12, 6, 10],
      gap: 8,
      radius: 9999,
      background: "success-subtle",
      color: "success-foreground",
    },
    // radius xs 4: only the focus ring's corners (the link has no fill).
    bookCall: { height: 18, gap: 6, radius: 4, color: "foreground" },
    separator: { width: content, height: 1, background: "border" },
    form: { width: content, height: 129, gap: 14 },
    question: { height: 24, color: "foreground", font: "heading-h3" },
    input: {
      width: content,
      height: 61,
      padding: [10, 0, 14, 0],
      border: { width: [0, 0, 1, 0], color: "muted-foreground" },
    },
    next: { width: 36, height: 36, radius: 8, background: "primary" },
    connect: { width: content, height: connectOf(w), gap: 14 },
    social: { height: 34, gap: 8, padding: [8, 0, 8, 0], radius: 4 },
  } satisfies ComponentFigma;
}

/**
 * The form states (MSG-072, MSG-073; `37:231`, drawn once 830 wide; OD-253: at 1440 they equal 1920, at 768 and 390
 * they take the step-1 geometry of those widths): steps 2 and 3 with "← Back" (159), the error row (Label/Small on an
 * 18px line, `destructive`, the alert-circle 16 and a 6 gap), the sending Next widening to the spinner and
 * "Sending…" (36 high, padding 0 12, 80%), and the success card (`60:402`: 1px `border`, radius xl 14, padding 28/24,
 * gap 12, the 28px round check, 148 high).
 */
export function letsTalkStatesFigma(w: Width) {
  const content = letsTalkContentWidth(w);
  return {
    stepWithBack: { width: content, height: 159, gap: 14 },
    // 390: the step-3 placeholder ("A project, a role, or just say hi…") wraps to two lines in the auto-growing field.
    step3WithBack: { width: content, height: w === 390 ? 165 : 159, gap: 14 },
    // 390: the email message (333 wide after the icon) wraps to two 18px lines in the 350 column.
    errorRow: { height: w === 390 ? 36 : 18, gap: 6, color: "destructive" },
    back: { height: 16, color: "muted-foreground", font: "mono-small", radius: 4 },
    sendingNext: { height: 36, padding: [0, 12, 0, 12], gap: 6, radius: 8, background: "primary" },
    // 390: the title and the reply line wrap to two lines each in the 300px inside the card (190).
    success: {
      width: content,
      height: w === 390 ? 190 : 148,
      padding: [28, 24, 28, 24],
      gap: 12,
      radius: 14,
      border: { width: 1, color: "border" },
    },
    // Its `accent-500` fill has no semantic token here; the pixel layer compares it at 1920.
    successCheck: { width: 28, height: 28, radius: 9999 },
  } satisfies ComponentFigma;
}
