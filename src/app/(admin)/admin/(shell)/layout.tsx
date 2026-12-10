import type { ReactNode } from "react";
import {
  AdminShellMobileHeader,
  AdminShellMobileTabBar,
  AdminShellSidebar,
  AdminSidebarStateProvider,
  AdminShellTopbar,
  LeaveDialog,
  MAIN_ID,
  OfflineBanner,
  readAdminNavCounts,
  readAdminSidebarCollapsed,
  requireAdminPage,
} from "@/features/admin-shell";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

// The shell gates every page on the owner session (an uncached Better Auth read of the request) before it can
// render anything, so it has no static shell worth showing first: allow it to block instead of validating it as an
// instant navigation (ADM-009, Next "blocking-prerender-dynamic", the auth-gating case). Each page below still has
// its own `loading.tsx` boundary, so a navigation shows the skeleton while the page streams. Admin routes only:
// public routes are a different root layout and stay static.
export const instant = false;

/**
 * Authenticated admin shell layout (`ADM-004, ADM-008, ADM-010..018`, `PRO-042`): verifies owner session
 * + TOTP before reading settings/profile or rendering shell chrome. The desktop sidebar's collapsed state comes
 * from the `plinth-admin-sidebar` cookie, so a reload paints the chosen width at once (ADM-018, ADM-019).
 */
export default async function AdminShellLayout({ children }: { children: ReactNode }) {
  await requireAdminPage();
  const [settings, profile, navCounts, sidebarCollapsed] = await Promise.all([
    getSiteSettings(),
    getPublishedProfile(),
    readAdminNavCounts(),
    readAdminSidebarCollapsed(),
  ]);
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;
  const siteDomain = new URL(siteUrl).host;
  const { name: ownerName, avatar: ownerAvatar } = ownerIdentity(profile, settings.title);

  return (
    <AdminSidebarStateProvider initialCollapsed={sidebarCollapsed}>
      <div className="flex min-h-dvh bg-app-background">
        <aside aria-label="Sidebar" className="sticky top-0 hidden h-dvh lg:flex">
          <AdminShellSidebar
            ownerName={ownerName}
            ownerAvatar={ownerAvatar}
            siteDomain={siteDomain}
            siteUrl={siteUrl}
            navCounts={navCounts}
          />
        </aside>
        <div className="flex h-dvh min-w-px flex-1 flex-col overflow-hidden lg:h-auto lg:overflow-visible">
          <AdminShellTopbar siteUrl={siteUrl} className="sticky top-0 z-40 hidden lg:flex" />
          <AdminShellMobileHeader
            ownerName={ownerName}
            ownerAvatar={ownerAvatar}
            siteDomain={siteDomain}
            siteUrl={siteUrl}
            className="shrink-0 lg:hidden"
          />
          <div className="flex min-h-px min-w-0 flex-1 flex-col gap-space-6 overflow-y-auto px-space-4 py-space-6 lg:overflow-visible lg:px-space-10 lg:pt-space-8 lg:pb-space-12">
            <OfflineBanner />
            <main id={MAIN_ID} tabIndex={-1} className="flex min-w-0 flex-1 flex-col outline-none">
              {children}
            </main>
          </div>
          <AdminShellMobileTabBar navCounts={navCounts} className="shrink-0 lg:hidden" />
        </div>
        <LeaveDialog />
      </div>
    </AdminSidebarStateProvider>
  );
}
