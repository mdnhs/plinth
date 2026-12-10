import "./globals.css";
// The global 404 renders outside every layout, so it loads the slices' hooks itself: the sections presence providers
// (PGS-063) for the footer menu (PGS-062) and the contact link hook (PGS-064).
import "@/features/experience";
import "@/features/github";
import "@/features/projects";
import "@/features/education";
import "@/features/tech-stack";
import "@/features/blog";
import "@/features/testimonials";
import "@/features/messages";
import { buildNotFoundMetadata, SiteFooter } from "@/features/pages";
import { getPublicTheme } from "@/server/theme";
import { themeAttributes } from "@/shared/lib/theme";
import { PageStripes } from "@/shared/ui/page-stripes";
import { SmoothScroll } from "@/shared/ui/smooth-scroll";
import { SystemThemeScript } from "@/shared/ui/theme-script";
import { htmlClassName, rootViewport } from "./_root/document";
import { NotFoundPage } from "./_root/not-found-page";

// "Page not found · <site title>" through the title template, noindex (PGS-070).
export const generateMetadata = () => buildNotFoundMetadata();
export const viewport = rootViewport;

/**
 * The 404 page for every URL no route matches (PGS-070, OD-219; `experimental.globalNotFound`), including the proxy's
 * `/_experience-not-found`, `/_projects-not-found`, `/_pages-not-found` and `/_dev-route-disabled` rewrites,
 * answered with HTTP 404.
 * Next renders no layout here, so this file is a full document: the public theme (SET-009, the cached settings, as
 * the `(site)` layout: no cookies or headers, so it stays static), the theme script in system mode, the stripes, the
 * `#top` target, the navbar row, the 404 row and the footer.
 */
export default async function GlobalNotFound() {
  const theme = await getPublicTheme();
  const { className, "data-accent": accent } = themeAttributes(theme);
  const system = theme.mode === "system";
  return (
    <html
      lang="en"
      className={htmlClassName(className)}
      data-accent={accent}
      suppressHydrationWarning={system || undefined}
    >
      <head>{system ? <SystemThemeScript /> : null}</head>
      <body>
        <div id="top" tabIndex={-1} data-slot="page-top" className="outline-none" />
        <SmoothScroll />
        <div className="relative">
          <PageStripes />
          <NotFoundPage />
          <SiteFooter />
        </div>
      </body>
    </html>
  );
}
