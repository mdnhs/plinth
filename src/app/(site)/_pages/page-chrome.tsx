import { getContactHref } from "@/features/pages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";

/**
 * The navbar row of About, Privacy and Terms (PGS-080, PGS-090): as on `/experience` (brand, Resume only with a PDF,
 * OD-109; 24px padding at 768 as `2022:4369`); Contact Me follows the contact link (MSG-043, PGS-064), as drawn.
 */
export async function PageNavbar() {
  const [profile, contactHref] = await Promise.all([getPublishedProfile(), getContactHref()]);
  if (!profile) return null;
  return (
    <HomeTopBar
      profile={toNavbarProfile(profile)}
      contactHref={contactHref ?? undefined}
      resumeHref={profile.resumeUrl}
      hideMissingResume
      tabletPadding={24}
    />
  );
}
