import type { Metadata, Viewport } from "next";
import "./globals.css";
import { getRequestTheme } from "@/server/theme";
import { fontVariables } from "@/shared/lib/fonts";
import { themeAttributes } from "@/shared/lib/theme";
import { cn } from "@/shared/lib/utils";

export const metadata: Metadata = {
  title: "Plinth",
};

// Next's default viewport meta plus viewport-fit=cover: without it iOS reports env(safe-area-inset-*) as 0,
// and the fixed bottom elements (Back to Top, the Toaster) add those insets to their offsets.
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// The theme lives on <html>, which cannot sit behind <Suspense>, so the root layout reads the
// request theme directly and blocks. This opts the whole app out of the static shell; see
// docs/architecture.md ("Theme on the server") for the trade-off.
export const instant = false;

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const { className, "data-accent": accent } = themeAttributes(await getRequestTheme());
  return (
    <html
      lang="en"
      className={cn("font-sans antialiased", fontVariables, className)}
      data-accent={accent}
    >
      <body>{children}</body>
    </html>
  );
}
