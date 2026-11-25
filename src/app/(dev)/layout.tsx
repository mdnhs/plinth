import type { ReactNode } from "react";
import "../globals.css";
import { getRequestTheme } from "@/server/theme";
import { themeAttributes } from "@/shared/lib/theme";
import { htmlClassName, rootMetadata, rootViewport } from "../_root/document";

export const metadata = rootMetadata;
export const viewport = rootViewport;

// The theme lives on <html>, which cannot sit behind <Suspense>, so this layout reads the override cookies
// directly and blocks. That makes the dev routes request-bound (no static shell); the public (site) layout is
// unaffected because it is a separate root layout. See docs/architecture.md ("Theme on the server").
export const instant = false;

/**
 * Root layout of the dev-only routes (/dev/..., the component gallery): the theme comes from the `plinth-mode` /
 * `plinth-accent` cookies the ThemeSwitcher writes (DSN-007, SET-011), never from the saved settings.
 */
// Not LayoutProps<"/">: this layout sits at "/" only as a route-group root and wraps /dev/* alone; it uses no
// params, so the plain children prop is the exact contract.
export default async function DevLayout({ children }: { children: ReactNode }) {
  const { className, "data-accent": accent } = themeAttributes(await getRequestTheme());
  return (
    <html lang="en" className={htmlClassName(className)} data-accent={accent}>
      <body>{children}</body>
    </html>
  );
}
