import { notFound } from "next/navigation";
import {
  CONTACT_PAGE_FALLBACK_TITLE,
  ContactPage,
  getContactPage,
  hasLetsTalkContent,
} from "@/features/messages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";
import { buildMetadata } from "@/features/seo";

/** The page is shown while switched on and the Let's Talk content has a block (MSG-080). */
async function readPage() {
  const page = await getContactPage();
  return page.visible && hasLetsTalkContent(page.content) ? page : null;
}

export async function generateMetadata() {
  const page = await readPage();
  if (!page) return {};
  const metadata = await buildMetadata({
    path: "/contact",
    title: page.metaTitle || page.title || CONTACT_PAGE_FALLBACK_TITLE,
    description: page.metaDescription || page.intro || undefined,
  });
  // MSG-082: the page's own "Show in Google" off asks for no index; the site switch (buildMetadata's noindex,
  // nofollow) wins when it is set.
  if (page.indexed || metadata.robots) return metadata;
  return { ...metadata, robots: { index: false, follow: true } };
}

/**
 * `/contact` (MSG-080..MSG-082): static, reading only the tagged cached views; the proxy answers a real 404 while
 * the page is off or empty (`contactRouteDecision`), and the page keeps a `notFound()` backstop. Contact Me in the
 * navbar row points at the content row on this page (`#contact`, MSG-043).
 */
export default async function ContactRoute() {
  const [page, profile] = await Promise.all([readPage(), getPublishedProfile()]);
  if (!page) notFound();
  return (
    <>
      {profile ? (
        <HomeTopBar
          profile={toNavbarProfile(profile)}
          resumeHref={profile.resumeUrl}
          hideMissingResume
          tabletPadding={24}
          contactHref="#contact"
        />
      ) : null}
      <main>
        <ContactPage page={page} />
      </main>
    </>
  );
}
