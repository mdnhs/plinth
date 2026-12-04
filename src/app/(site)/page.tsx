import { getPublishedProfile, HeroSection } from "@/features/profile";
import { buildMetadata } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import type { ThemeAccent } from "@/shared/lib/theme";

export async function generateMetadata() {
  const [settings, profile] = await Promise.all([getSiteSettings(), getPublishedProfile()]);
  return buildMetadata({
    path: "/",
    description: settings.description || profile.bio || undefined,
  });
}

export default async function HomePage() {
  const [profile, settings] = await Promise.all([getPublishedProfile(), getSiteSettings()]);
  return (
    <main>
      <HeroSection profile={profile} accent={settings.accent as ThemeAccent} />
    </main>
  );
}
