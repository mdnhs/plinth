import type { ReactNode } from "react";
import {
  AdminShellMobileHeader,
  AdminShellMobileTabBar,
  AdminShellSidebar,
  AdminShellTopbar,
  LeaveDialog,
  MAIN_ID,
  OfflineBanner,
  requireAdminPage,
} from "@/features/admin-shell";
import { getPublishedProfile } from "@/features/profile";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

/**
 * Authenticated admin shell layout (`ADM-004, ADM-008, ADM-010..018`, `PRO-042`): verifies owner session
 * + TOTP before reading settings/profile or rendering shell chrome.
 */
export default async function AdminShellLayout({ children }: { children: ReactNode }) {
  await requireAdminPage();
  const [settings, profile] = await Promise.all([getSiteSettings(), getPublishedProfile()]);
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;
  const siteDomain = new URL(siteUrl).host;
  const ownerName = profile.version > 0 && profile.fullName ? profile.fullName : settings.title;
  const ownerAvatar = profile.avatarUrl
    ? { src: profile.avatarUrl, width: 128, height: 128, alt: ownerName }
    : undefined;

  return (
    <div className="flex min-h-dvh bg-app-background">
      <aside aria-label="Sidebar" className="sticky top-0 hidden h-dvh lg:flex">
        <AdminShellSidebar
          ownerName={ownerName}
          ownerAvatar={ownerAvatar}
          siteDomain={siteDomain}
          siteUrl={siteUrl}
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
        <AdminShellMobileTabBar className="shrink-0 lg:hidden" />
      </div>
      <LeaveDialog />
    </div>
  );
}
