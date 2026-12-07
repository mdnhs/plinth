import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";

/**
 * The navbar row of About, Privacy and Terms (PGS-080, PGS-090): as on `/experience` (brand, Resume only with a PDF,
 * OD-109; 24px padding at 768 as `2022:4369`). The Contact Me button the frames draw waits for the contact lane.
 */
export async function PageNavbar() {
  const profile = await getPublishedProfile();
  if (!profile) return null;
  return (
    <HomeTopBar
      profile={toNavbarProfile(profile)}
      resumeHref={profile.resumeUrl}
      hideMissingResume
      tabletPadding={24}
    />
  );
}
