// client: watches the DOM and animates elements with motion when they scroll into view
"use client";

import { animate, inView } from "motion";
import { useEffect } from "react";

/** Elements that fade and rise as they scroll into view (headers by data-slot, plus the section item cards). */
const SELECTOR = [
  '[data-slot="experience-item"]',
  '[data-slot="education-item"]',
  '[data-slot="project-grid"] > li',
  '[data-slot="blog-row"]',
  '[data-slot="quote-card-item"]',
  '[data-slot="tech-group"]',
  '[data-slot="github-body"]',
  '[data-slot="lets-talk-content"]',
  '[data-slot="about-actions"]',
].join(",");

const EASE = [0.16, 1, 0.3, 1] as const;

/**
 * Mount once in the public layout. Every matching element that starts below the fold is hidden, then revealed
 * with motion (`inView` + `animate`) the first time it scrolls into view; elements already on screen, and visitors
 * with reduced motion, are left alone. The inline styles are removed afterwards so hover styles keep working.
 */
export function ScrollReveal() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const seen = new WeakSet<Element>();
    const stops: Array<() => void> = [];

    let pending = false;
    const scan = () => {
      pending = false;
      for (const el of document.querySelectorAll<HTMLElement>(SELECTOR)) {
        if (seen.has(el)) continue;
        // Only touch an element React has already hydrated, otherwise the style would be a hydration mismatch.
        if (!Object.keys(el).some((key) => key.startsWith("__reactFiber"))) {
          pending = true;
          continue;
        }
        seen.add(el);
        if (el.getBoundingClientRect().top < window.innerHeight) continue;
        el.style.opacity = "0";
        el.style.transform = "translateY(32px)";
        el.style.filter = "blur(6px)";
        // Siblings that scroll in together ripple one after another (up to four steps).
        const delay = ((el.parentElement ? [...el.parentElement.children].indexOf(el) : 0) % 4) * 0.09;
        stops.push(
          inView(
            el,
            () => {
              animate(
                el,
                { opacity: 1, transform: "translateY(0px)", filter: "blur(0px)" },
                {
                  duration: 0.8,
                  delay,
                  ease: EASE,
                  onComplete: () => {
                    // After motion's own final style write.
                    setTimeout(() => {
                      for (const name of ["opacity", "transform", "filter"]) el.style.removeProperty(name);
                    }, 50);
                  },
                },
              );
            },
            { amount: 0.15 },
          ),
        );
      }
    };

    scan();
    // Streamed sections hydrate later: keep looking until every match has been picked up.
    const retry = window.setInterval(() => {
      scan();
      if (!pending) window.clearInterval(retry);
    }, 300);
    const observer = new MutationObserver(scan);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => {
      observer.disconnect();
      window.clearInterval(retry);
      for (const stop of stops) stop();
    };
  }, []);

  return null;
}
