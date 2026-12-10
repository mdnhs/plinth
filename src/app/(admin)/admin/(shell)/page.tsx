import { collectOverviewData, OverviewDashboard, requireAdminPage } from "@/features/admin-shell";
// Registers the Experience, Projects, Education, Tech stack, Blog, Testimonials and Messages Overview sources (EXP-080, PRJ-081,
// EDU-077, TEC-077, TEC-078, BLG-080, TST-077, MSG-085) even if this module is evaluated before the admin layout.
import "@/features/experience";
import "@/features/projects";
import "@/features/education";
import "@/features/tech-stack";
import "@/features/blog";
import "@/features/testimonials";
import "@/features/messages";
// GitHub registers no Overview source (OD-276); imported like the others so its hooks exist on this page (GHB-046).
import "@/features/github";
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
