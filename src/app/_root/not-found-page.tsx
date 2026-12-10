import { getContactHref, getNotFoundCopy, NotFoundView } from "@/features/pages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";

/**
 * The public 404 content (PGS-070, PGS-071) shared by `src/app/global-not-found.tsx` (unmatched URLs and the proxy's
 * not-found rewrites) and `src/app/(site)/not-found.tsx` (`notFound()` in a site page): the navbar row as on the
 * list pages (brand, Resume only with a PDF, OD-109; 24px padding at 768 as `73:1379`) and the 404 row. Cached,
 * tagged reads only, so the page stays static. The footer is added by the caller (the layout or the global 404).
 */
export async function NotFoundPage() {
  const [copy, contactHref, profile] = await Promise.all([
    getNotFoundCopy(),
    getContactHref(),
    getPublishedProfile(),
  ]);
  return (
    <NotFoundView
      copy={copy}
      contactHref={contactHref}
      navbar={
        profile ? (
          <HomeTopBar
            profile={toNavbarProfile(profile)}
            // MSG-043: Contact Me follows the contact link, as the 404's "Contact me" (PGS-064).
            contactHref={contactHref ?? undefined}
            resumeHref={profile.resumeUrl}
            hideMissingResume
            tabletPadding={24}
          />
        ) : null
      }
    />
  );
}
