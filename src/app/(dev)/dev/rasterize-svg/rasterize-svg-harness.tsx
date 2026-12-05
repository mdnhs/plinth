// client: exposes the browser-only rasterizeSvgToPng on window for the Playwright spec
"use client";

import { useEffect } from "react";
import { rasterizeSvgToPng } from "@/shared/lib/rasterize-svg";

declare global {
  interface Window {
    plinthRasterizeSvg?: typeof rasterizeSvgToPng;
  }
}

/** Sets `window.plinthRasterizeSvg` after hydration, then `data-rasterize-ready` on <html> for the spec to wait on. */
export function RasterizeSvgHarness() {
  useEffect(() => {
    const html = document.documentElement;
    window.plinthRasterizeSvg = rasterizeSvgToPng;
    html.setAttribute("data-rasterize-ready", "");
    return () => {
      delete window.plinthRasterizeSvg;
      html.removeAttribute("data-rasterize-ready");
    };
  }, []);
  return null;
}
