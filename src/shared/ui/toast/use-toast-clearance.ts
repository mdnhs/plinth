// client: measures a fixed bottom bar so the toasts sit above it (ADM-035)
"use client";

import { useEffect, useId, type RefObject } from "react";
import { setBottomClearance } from "./toast-store";

/** The toasts' gap above the bar (the Toast frame's 16px stack gap). */
export const TOAST_BAR_GAP = 16;

function isFixed(el: HTMLElement): boolean {
  for (
    let node: HTMLElement | null = el;
    node && node !== document.body;
    node = node.parentElement
  ) {
    if (getComputedStyle(node).position === "fixed") return true;
  }
  return false;
}

/**
 * Reports the space from the bar's top edge to the bottom of the viewport while the bar is shown and fixed (a
 * floating SaveBar, the docked mobile action bar), so the Toaster moves above it instead of covering Publish. A bar
 * in the page flow (unless `docked`), a hidden one (`display: none` below or above a breakpoint) or an unmounted one
 * reports nothing.
 */
export function useToastClearance(
  ref: RefObject<HTMLElement | null>,
  /** `docked`: a bar in the page flow that sits at the viewport's bottom (the mobile tab bar, MSG-067). */
  options?: { docked?: boolean },
) {
  const docked = Boolean(options?.docked);
  const id = useId();
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => {
      const rect = el.getBoundingClientRect();
      const shown = rect.width > 0 && rect.height > 0 && (docked || isFixed(el));
      const space = window.innerHeight - rect.top;
      setBottomClearance(id, shown && space > 0 ? Math.ceil(space) + TOAST_BAR_GAP : 0);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(el);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      setBottomClearance(id, 0);
    };
  }, [id, ref, docked]);
}
