import type { Metadata, Viewport } from "next";
import { fontVariables } from "@/shared/lib/fonts";
import { cn } from "@/shared/lib/utils";

// Shared by the root layouts of the (site) and (dev) route groups (multiple root layouts, see
// docs/architecture.md "Theme on the server"); a private folder, so it is never a route.

// Dev gallery only: the public (site) layout builds its metadata from the site settings (features/seo).
export const rootMetadata: Metadata = {
  title: "Plinth",
};

// Next's default viewport meta plus viewport-fit=cover: without it iOS reports env(safe-area-inset-*) as 0,
// and the fixed bottom elements (Back to Top, the Toaster) add those insets to their offsets.
export const rootViewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/** Class list for <html>: fonts, smoothing, and the theme class (`dark` or nothing). */
export function htmlClassName(themeClass: string): string {
  return cn("font-sans antialiased", fontVariables, themeClass);
}
