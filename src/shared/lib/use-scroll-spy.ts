// client: reads scroll position and observes sections in the browser
"use client";

import { useEffect, useState } from "react";

/*
 * Scroll-spy for the sticky navbars (Figma 150:488 "Active = section in view", "Top 2px line = page scroll
 * progress (width = scroll %)").
 *
 * Rule (deterministic): the activation band is the top 40% of the viewport (IntersectionObserver root =
 * viewport, rootMargin "0px 0px -60% 0px"). A section is "in the band" while its box overlaps it, i.e. its
 * top has crossed the line at 40% of the viewport height and its bottom is still below the viewport top.
 * The active section is the LAST of `ids` (document order) in the band, so the section whose top crossed
 * the line most recently wins over the one it is pushing out. While no section is in the band (a gap, or
 * above the first section) the previous value is kept ("" before any section was reached). When the page
 * is scrolled to the bottom, the last section is active (a short last section never reaches the line).
 * An anchor jump puts the target's top at 0 (or its scroll-margin), inside the band, so the clicked
 * section becomes active.
 *
 * `progress` is scrollY / (scrollHeight - innerHeight), clamped to 0..1 (0 when the page does not scroll),
 * updated once per animation frame on scroll and resize.
 *
 * SSR-safe: the first render (server and hydration) is { activeId: "", progress: 0 }; everything else runs
 * in effects. Observers and listeners are removed on unmount and when the ids change.
 */

export const SPY_ROOT_MARGIN = "0px 0px -60% 0px";
const BOTTOM_EPSILON = 1;

/** The rule above, as a pure function. */
export function pickActive(
  ids: readonly string[],
  inBand: ReadonlySet<string>,
  atBottom: boolean,
  previous: string,
): string {
  if (atBottom && ids.length > 0) return ids[ids.length - 1]!;
  for (let i = ids.length - 1; i >= 0; i--) if (inBand.has(ids[i]!)) return ids[i]!;
  return previous;
}

/** Page scroll progress 0..1. */
export function scrollProgress(scrollY: number, scrollHeight: number, innerHeight: number): number {
  const range = scrollHeight - innerHeight;
  if (range <= 0) return 0;
  return Math.min(1, Math.max(0, scrollY / range));
}

export function useScrollSpy(ids: string[]): { activeId: string; progress: number } {
  const [activeId, setActiveId] = useState("");
  const [progress, setProgress] = useState(0);
  const key = ids.join("\u0000");

  useEffect(() => {
    const list = key ? key.split("\u0000") : [];
    const inBand = new Set<string>();
    let atBottom = false;
    let frame = 0;
    let pending = false;

    const measure = () => {
      pending = false;
      const doc = document.documentElement;
      const p = scrollProgress(window.scrollY, doc.scrollHeight, window.innerHeight);
      const range = doc.scrollHeight - window.innerHeight;
      atBottom = range > 0 && window.scrollY >= range - BOTTOM_EPSILON;
      setProgress(p);
      setActiveId((prev) => pickActive(list, inBand, atBottom, prev));
    };
    const onScroll = () => {
      if (pending) return;
      pending = true;
      frame = requestAnimationFrame(measure);
    };

    let observer: IntersectionObserver | undefined;
    if (typeof IntersectionObserver !== "undefined") {
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) inBand.add(entry.target.id);
            else inBand.delete(entry.target.id);
          }
          setActiveId((prev) => pickActive(list, inBand, atBottom, prev));
        },
        { rootMargin: SPY_ROOT_MARGIN },
      );
      for (const id of list) {
        const el = document.getElementById(id);
        if (el) observer.observe(el);
      }
    }

    measure();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (pending) cancelAnimationFrame(frame);
    };
  }, [key]);

  return { activeId, progress };
}
