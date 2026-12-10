import "../globals.css";
// Registers the slices' hooks for every public page: the hero current role and proof stat (EXP-079, PRJ-080) and the
// sections presence providers (PGS-063), so the footer menu lists every rendered section on every page (PGS-062).
import "@/features/experience";
import "@/features/github";
import "@/features/projects";
import "@/features/education";
import "@/features/tech-stack";
import "@/features/blog";
import "@/features/testimonials";
// The contact link provider (MSG-042, PGS-064) registers with `@/features/messages`.
import "@/features/messages";
import { SiteFooter } from "@/features/pages";
import { getPublicTheme } from "@/server/theme";
import { themeAttributes } from "@/shared/lib/theme";
import { ModeCookieScript, SystemThemeScript } from "@/shared/ui/theme-script";
import { PageStripes } from "@/shared/ui/page-stripes";
import { ScrollProgress } from "@/shared/ui/motion-in";
import { ScrollReveal } from "@/shared/ui/scroll-reveal";
import { SmoothScroll } from "@/shared/ui/smooth-scroll";
import { UrlStateProvider } from "@/shared/ui/url-state";
import { buildRootMetadata } from "@/features/seo";
import { htmlClassName, rootViewport } from "../_root/document";

// Site-wide defaults from the cached settings (SEO-001, SEO-002): metadataBase, title template, description.
export const generateMetadata = () => buildRootMetadata();
export const viewport = rootViewport;

/**
 * Root layout of the public site (SET-009, SET-010). The theme is the owner's saved one, read through the cached
 * `getSiteSettings()` (tag `site-settings`), so the layout reads no cookies or headers and the routes under it
 * keep a prerendered static shell; a settings save revalidates it. The `#top` target (PGS-066) is the first element of
 * the body, and the site footer (PGS-060) follows every page. The dev gallery has its own root layout with
 * the cookie override (src/app/(dev)/layout.tsx).
 */
export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const theme = await getPublicTheme();
  const { className, "data-accent": accent, style } = themeAttributes(theme);
  const system = theme.mode === "system";
  return (
    <html
      lang="en"
      className={htmlClassName(className)}
      data-accent={accent}
      style={style}
      // The head script (system mode, or the visitor's `plinth-mode` cookie) sets `dark` on <html> before
      // hydration on purpose, so React must not report that one attribute. It covers this element's own attributes only.
      suppressHydrationWarning
    >
      <head>{system ? <SystemThemeScript /> : <ModeCookieScript />}</head>
      <body>
        <div id="top" tabIndex={-1} data-slot="page-top" className="outline-none" />
        <SmoothScroll />
        <ScrollReveal />
        <ScrollProgress />
        <UrlStateProvider>
          {/* The page's side stripes sit under every row (Figma `Background / side stripes`). */}
          <div className="relative">
            <PageStripes />
            {children}
            {/* PGS-060: the one footer of every public page, after the page content (Blog pages included). */}
            <SiteFooter />
          </div>
        </UrlStateProvider>
      </body>
    </html>
  );
}
