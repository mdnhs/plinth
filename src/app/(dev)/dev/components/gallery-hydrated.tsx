// client: needs an effect: it marks <html> once React has hydrated the gallery (e2e readiness signal)
"use client";

import { useEffect } from "react";

/**
 * Sets `data-gallery-hydrated` on <html> after hydration. Rendered last inside the gallery's <main>, so its
 * effect runs in the same commit as every entry: once the attribute exists, the entries' event handlers
 * are attached. Playwright waits for it (`e2e/support/gallery-test.ts`) instead of sleeping or retrying.
 */
export function GalleryHydrated() {
  useEffect(() => {
    const html = document.documentElement;
    html.setAttribute("data-gallery-hydrated", "");
    return () => html.removeAttribute("data-gallery-hydrated");
  }, []);
  return null;
}
