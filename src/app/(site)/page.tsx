import { getPublishedProfile, HeroEmptyState, HeroSection } from "@/features/profile";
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
  const [profile, settings] = await Promise.all([getPublishedProfile(), getSiteSettings()]);
  return (
    <main>
      {profile ? (
        <HeroSection profile={profile} accent={settings.accent as ThemeAccent} />
      ) : (
        <HeroEmptyState siteTitle={settings.title} description={settings.description || undefined} />
      )}
    </main>
  );
}
