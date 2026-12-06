import "../globals.css";
// Registers the Experience and Projects hooks (hero current role and proof stat, EXP-079, PRJ-080) for every
// public page.
import "@/features/experience";
import "@/features/projects";
import { getPublicTheme } from "@/server/theme";
import { themeAttributes } from "@/shared/lib/theme";
import { SystemThemeScript } from "@/shared/ui/theme-script";
import { PageStripes } from "@/shared/ui/page-stripes";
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
 * keep a prerendered static shell; a settings save revalidates it. The dev gallery has its own root layout with
 * the cookie override (src/app/(dev)/layout.tsx).
 */
export default async function SiteLayout({ children }: LayoutProps<"/">) {
  const theme = await getPublicTheme();
  const { className, "data-accent": accent } = themeAttributes(theme);
  const system = theme.mode === "system";
  return (
    <html
      lang="en"
      className={htmlClassName(className)}
      data-accent={accent}
      // Only in system mode: SystemThemeScript adds `dark` to <html> before hydration on purpose, so React must
      // not report that one attribute. suppressHydrationWarning covers this element's own attributes only.
      suppressHydrationWarning={system || undefined}
    >
      <head>{system ? <SystemThemeScript /> : null}</head>
      <body>
        <SmoothScroll />
        <UrlStateProvider>
          {/* The page's side stripes sit under every row (Figma `Background / side stripes`). */}
          <div className="relative">
            <PageStripes />
            {children}
          </div>
        </UrlStateProvider>
      </body>
    </html>
  );
}
