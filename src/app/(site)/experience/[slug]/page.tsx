import { connection } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { ExperienceDetail, getExperienceDetail, HatchRow } from "@/features/experience";
import { contactHref } from "@/features/messages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";
import { buildMetadata } from "@/features/seo";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = await getExperienceDetail(slug);
  if (view.kind !== "role") return buildMetadata({ path: `/experience/${slug}` });
  const { role } = view;
  // EXP-075: meta title or "<Role> at <Company>", meta description or the summary; the uploaded share image wins.
  return buildMetadata({
    path: `/experience/${role.slug}`,
    title: role.metaTitle || `${role.role} at ${role.company}`,
    description: role.metaDescription || role.summary,
    type: "article",
    ...(role.ogImageUrl ? { image: role.ogImageUrl } : {}),
  });
}

/**
 * `/experience/[slug]` (EXP-064, EXP-068, EXP-069). The layout and navbar shell is prerendered; the role renders per
 * request from the cached read (tag `experience`), because Next 16 caches a page first rendered for a slug unknown
 * at build behind the fallback shell without its data tags, so a publish (tag or path revalidation) would not reach
 * it. The proxy has already answered old slugs (308) and missing roles (404); the notFound()/redirect() below only
 * cover a publish racing the proxy.
 */
export default function ExperienceDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={null}>
      <DetailContent params={params} />
    </Suspense>
  );
}

async function DetailContent({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const [view, profile] = await Promise.all([getExperienceDetail(slug), getPublishedProfile()]);
  if (view.kind === "redirect") permanentRedirect(`/experience/${view.to}`);
  if (view.kind === "missing") notFound();
  return (
    <>
      {profile ? (
        <HomeTopBar
          profile={toNavbarProfile(profile)}
          // MSG-043: Contact Me follows the contact link (the Contact page, or the home section).
          contactHref={(await contactHref()) ?? undefined}
          resumeHref={profile.resumeUrl}
          hideMissingResume
          tabletPadding={24}
        />
      ) : null}
      <main>
        <ExperienceDetail role={view.role} next={view.next} />
        <HatchRow slot="detail-footer-divider" />
      </main>
    </>
  );
}
