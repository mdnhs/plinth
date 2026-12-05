import {
  getHeroProofStats,
  getPublishedProfile,
  HeroEmptyState,
  HeroSection,
  toNavbarProfile,
} from "@/features/profile";
import { HomeNavbar } from "@/features/profile/client";
import { buildMetadata } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import type { ThemeAccent } from "@/shared/lib/theme";

export async function generateMetadata() {
  const [settings, profile] = await Promise.all([getSiteSettings(), getPublishedProfile()]);
  return buildMetadata({
    path: "/",
    // PRO-044: the site description, else the published hero bio; nothing when neither exists.
    description: settings.description || profile?.bio || undefined,
  });
}

export default async function HomePage() {
  const [profile, settings, proofStats] = await Promise.all([
    getPublishedProfile(),
    getSiteSettings(),
    getHeroProofStats(),
  ]);
  if (!profile) {
    return (
      <main>
        <HeroEmptyState
          siteTitle={settings.title}
          description={settings.description || undefined}
        />
      </main>
    );
  }
  return (
    <>
      {/* PRO-041: the navbar lists only the sections this page renders; the hero is the only one so far. */}
      <HomeNavbar sections={[]} profile={toNavbarProfile(profile)} resumeHref={profile.resumeUrl} />
      <main>
        <HeroSection
          profile={profile}
          accent={settings.accent as ThemeAccent}
          proofStats={proofStats}
        />
      </main>
    </>
  );
}
