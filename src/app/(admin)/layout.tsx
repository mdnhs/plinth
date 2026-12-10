import type { Metadata } from "next";
import type { ReactNode } from "react";
import "../globals.css";
// Registers the Experience, Projects, Education, Tech stack, Blog, Testimonials and Messages hooks (Sections summary, nav count,
// SEO rule; EXP-077, EXP-078, PRJ-078, PRJ-079, EDU-076, TEC-076, TEC-078, BLG-077, BLG-079, TST-076, MSG-059, MSG-087) for every admin
// page.
import "@/features/experience";
import "@/features/projects";
import "@/features/education";
import "@/features/tech-stack";
import "@/features/blog";
import "@/features/testimonials";
// Messages also registers the contact link provider (MSG-042) the Not found editor preview reads (PGS-064).
import "@/features/messages";
// Registers the Pages rows of the SEO Pages card and the pages meta description rule (PGS-101, PGS-102).
import "@/features/pages";
// Registers the GitHub section presence and the Sections row summary (GHB-046).
import "@/features/github";
import { AdminProviders, SkipLink } from "@/features/admin-shell";
import { getAdminTheme } from "@/server/theme";
import { themeAttributes } from "@/shared/lib/theme";
import { SystemThemeScript } from "@/shared/ui/theme-script";
import { htmlClassName, rootViewport } from "../_root/document";

export const metadata: Metadata = {
  title: {
    default: "Admin",
    template: "%s · Admin · Plinth",
  },
  robots: { index: false, follow: false },
};

export const viewport = rootViewport;

// The admin theme reads override cookies before falling back to saved site settings, and admin routes depend
// on request cookies for auth. Keeping this root layout separate from (site) keeps public routes static (ADM-001).
export const instant = false;

/**
 * Root layout for `/admin/*` (ADM-001..003, ADM-060, ADM-070): sets the admin theme without flash, blocks
 * search indexing, mounts TooltipProvider and Toaster once, and places SkipLink as the first focusable item.
 */
export default async function AdminRootLayout({ children }: { children: ReactNode }) {
  const theme = await getAdminTheme();
  const { className, "data-accent": accent, style } = themeAttributes(theme);
  const system = theme.mode === "system";
  return (
    <html
      lang="en"
      className={htmlClassName(className)}
      data-accent={accent}
      style={style}
      suppressHydrationWarning={system || undefined}
    >
      <head>{system ? <SystemThemeScript /> : null}</head>
      <body className="min-h-dvh bg-app-background text-foreground">
        <AdminProviders>
          <SkipLink />
          {children}
        </AdminProviders>
      </body>
    </html>
  );
}
