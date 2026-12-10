// client: Lenis needs the window, requestAnimationFrame and wheel/touch events.
"use client";

import Lenis from "lenis";
import { useEffect } from "react";

/**
 * Smooth scrolling for the public site (Lenis). Renders nothing.
 * - Off when the visitor prefers reduced motion (checked once and on change).
 * - Wheel scrolling inside dialogs, sheets and anything marked `data-lenis-prevent` stays native, so the
 *   lightbox, mobile menu and scrollable panels keep their own scroll.
 * - Native anchor links and `window.scrollTo` keep working; Lenis only smooths wheel and touch input.
 */
export function SmoothScroll() {
  useEffect(() => {
    const query = window.matchMedia("(prefers-reduced-motion: reduce)");
    let lenis: Lenis | null = null;
    let frame = 0;

    const raf = (time: number) => {
      lenis?.raf(time);
      frame = requestAnimationFrame(raf);
    };
    const stop = () => {
      cancelAnimationFrame(frame);
      lenis?.destroy();
      lenis = null;
    };
    const start = () => {
      if (lenis) return;
      lenis = new Lenis({
        anchors: true,
        prevent: (node) => node.closest("[data-lenis-prevent], [role='dialog'], [data-scroll-locked]") !== null,
        // A horizontal-dominant swipe over `[data-lenis-x]` (the GitHub calendar) stays native so the strip scrolls; a
        // vertical or diagonal one still goes through Lenis, so the page never fights a half-finished smooth scroll.
        virtualScroll: ({ deltaX, deltaY, event }) => {
          const target = event.target;
          const overStrip = target instanceof Element && target.closest("[data-lenis-x]") !== null;
          return !(overStrip && Math.abs(deltaX) > Math.abs(deltaY));
        },
      });
      frame = requestAnimationFrame(raf);
    };
    const sync = () => (query.matches ? stop() : start());

    sync();
    query.addEventListener("change", sync);
    return () => {
      query.removeEventListener("change", sync);
      stop();
    };
  }, []);

  return null;
}
