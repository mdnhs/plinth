// client: follows the visual viewport so a docked bottom bar stays above an on-screen keyboard
"use client";

import { useEffect, type RefObject } from "react";

/**
 * Keeps an element docked to the bottom of the screen above the on-screen keyboard (the Messages mobile composer,
 * MSG-066; the same visual-viewport rule as the bottom form of EDU-051). Whether the keyboard resizes the page or
 * overlays it (iOS Safari, Chrome Android's default), the visible band is the visual viewport: the element gets
 * `--keyboard-inset` = `innerHeight - (height + offsetTop)` (at least 0) and `data-keyboard="open"` while it is above
 * 0, recomputed once per frame on the viewport's `resize` and `scroll`. A pinch zoom (`scale` not 1) keeps the last
 * inset, so the element does not jump. Without a visual viewport the inset stays 0.
 */
export function useKeyboardInset(ref: RefObject<HTMLElement | null>, enabled = true) {
  useEffect(() => {
    const el = ref.current;
    if (!enabled || !el) return;
    const viewport = window.visualViewport;
    const update = () => {
      if (!viewport) return el.style.setProperty("--keyboard-inset", "0px");
      if (Math.abs((viewport.scale ?? 1) - 1) > 0.01) return;
      const inset = Math.max(
        0,
        Math.round(window.innerHeight - (viewport.height + viewport.offsetTop)),
      );
      el.style.setProperty("--keyboard-inset", `${inset}px`);
      if (inset > 0) el.setAttribute("data-keyboard", "open");
      else el.removeAttribute("data-keyboard");
    };
    let frame = 0;
    const schedule = () => {
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        update();
      });
    };
    update();
    viewport?.addEventListener("resize", schedule);
    viewport?.addEventListener("scroll", schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      viewport?.removeEventListener("resize", schedule);
      viewport?.removeEventListener("scroll", schedule);
      el.style.removeProperty("--keyboard-inset");
      el.removeAttribute("data-keyboard");
    };
  }, [ref, enabled]);
}
