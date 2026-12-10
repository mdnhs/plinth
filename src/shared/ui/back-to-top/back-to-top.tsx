// client: follows the page scroll and scrolls the window
"use client";

import { useEffect, useState } from "react";
import { Icon } from "@/shared/ui/icon/icon";

/*
 * Figma Back to Top 150:549 (83x78): the "Tooltip" above the "Button", gap 6, centred.
 * - Button 44x44: `background` circle, 1px `border`, Shadow/md, 20px arrow-up-01 `foreground`.
 * - Tooltip: `primary` fill, radius sm 6, padding 6/10, Caption "Back to top" `primary-foreground` (16px line).
 *   The 83x78 node is the tooltip (83x28) + 6 + the button: it is not shadow bleed (the node clips).
 * Description: "Floating bottom-right button, appears after one screen of scroll. Tooltip on hover." (and the
 * flow note in 124:340: "Bottom-right, appears after 1 screen of scroll").
 * - Threshold: visible while scrollY >= window.innerHeight (one screen), checked once per frame on scroll and
 *   resize. Position: the button is fixed 24px from the bottom and right edges (no Figma value; space-6), plus
 *   the iOS safe-area insets (env(), 0 on desktop; the root layout sets viewport-fit=cover); the
 *   tooltip is centred above it, 6px up (absolute, so it does not push the button away from the edge).
 * - Hidden state: `invisible` (visibility: hidden) + opacity 0 + `inert`, so it is neither seen, clicked nor
 *   focusable. It fades (opacity and visibility, 200ms; no Figma motion); the global reduced-motion rule
 *   makes that instant.
 * - The tooltip shows while the button is hovered or keyboard-focused; it is decorative (aria-hidden), the
 *   button is named "Back to top".
 * - Click: window.scrollTo top, smooth, or instant when the user prefers reduced motion (native scroll, which Lenis
 *   leaves alone; see shared/ui/smooth-scroll). Focus stays on the button until it hides; then the browser moves it to the body.
 */
export function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    let pending = false;
    const measure = () => {
      pending = false;
      setVisible(window.scrollY >= window.innerHeight);
    };
    const onScroll = () => {
      if (pending) return;
      pending = true;
      frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (pending) cancelAnimationFrame(frame);
    };
  }, []);

  const toTop = () => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
  };

  return (
    <div
      data-slot="back-to-top"
      data-state={visible ? "visible" : "hidden"}
      inert={!visible}
      className={[
        "group pointer-events-none fixed right-[calc(var(--spacing-space-6)_+_env(safe-area-inset-right,0px))] bottom-[calc(var(--spacing-space-6)_+_env(safe-area-inset-bottom,0px))] z-40 flex transition-[opacity,visibility,transform] duration-250 ease-[cubic-bezier(0.16,1,0.3,1)]",
        visible ? "visible translate-y-0 scale-100 opacity-100" : "invisible translate-y-2 scale-95 opacity-0",
      ].join(" ")}
    >
      {/* A zero-width box centred over the button centres the tooltip by layout (no transform, which
          would put its edges on half pixels). */}
      <span
        aria-hidden="true"
        className="absolute bottom-[calc(100%+var(--spacing-space-1-5))] left-1/2 flex w-0 justify-center"
      >
        <span
          data-slot="back-to-top-tooltip"
          className="invisible flex shrink-0 rounded-sm bg-primary px-space-2-5 py-space-1-5 text-caption leading-4 whitespace-nowrap text-primary-foreground opacity-0 transition-[opacity,visibility] duration-200 group-has-[button:focus-visible]:visible group-has-[button:focus-visible]:opacity-100 group-has-[button:hover]:visible group-has-[button:hover]:opacity-100"
        >
          Back to top
        </span>
      </span>
      <button
        type="button"
        aria-label="Back to top"
        data-slot="back-to-top-button"
        onClick={toTop}
        className="group/btt pointer-events-auto flex size-11 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground shadow-md transition-[background-color,border-color,transform,box-shadow] duration-200 outline-none hover:border-ring hover:bg-accent hover:shadow-lg active:scale-95 focus-visible:ring-focus forced-colors:border-[CanvasText]"
      >
        <Icon
          name="arrow-up-01"
          size={20}
          className="transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/btt:-translate-y-0.5"
        />
      </button>
    </div>
  );
}
