import { collectOverviewData, OverviewDashboard, requireAdminPage } from "@/features/admin-shell";
// Registers the Experience and Projects Overview sources (EXP-080, PRJ-081) even if this module is evaluated before
// the admin layout.
import "@/features/experience";
import "@/features/projects";
import { getPublishedProfile, ownerIdentity, registerProfileOverview } from "@/features/profile";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";

registerProfileOverview();

/**
 * Authenticated `/admin` Overview page (`ADM-040..050`, `PRO-042..043`): server-renders aggregated stats,
 * attention items, activity, and profile completeness from registered sources.
 */
export default async function AdminOverviewPage() {
  await requireAdminPage("/admin");
  const [settings, profile, snapshot] = await Promise.all([
    getSiteSettings(),
    getPublishedProfile(),
    collectOverviewData(),
  ]);
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;
  const ownerName = ownerIdentity(profile, settings.title).name;

  return <OverviewDashboard ownerName={ownerName} siteUrl={siteUrl} snapshot={snapshot} />;
}
