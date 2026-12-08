import { connection } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import { getProjectDetail, ProjectDetail, projectJsonLd } from "@/features/projects";
import { contactHref } from "@/features/messages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";
import { buildMetadata, canonicalUrl, JsonLd } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";
import { HatchRow } from "@/shared/ui/page-row";

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const view = await getProjectDetail(slug);
  if (view.kind !== "project") return buildMetadata({ path: `/projects/${slug}` });
  const { project } = view;
  return buildMetadata({
    path: `/projects/${project.slug}`,
    title: project.metaTitle || `${project.name} — ${project.role}`,
    description: project.metaDescription || project.summary,
    type: "article",
    ...(project.ogImageUrl ? { image: project.ogImageUrl } : {}),
  });
}

/**
 * `/projects/[slug]` (PRJ-066, PRJ-070, OD-135). The layout and navbar shell is prerendered; the project renders per
 * request from the cached read (tag `projects`), as the Experience detail page does: Next 16 caches a page first
 * rendered for a slug unknown at build behind the fallback shell without its data tags, so a publish would not
 * reach it. The proxy has already answered old slugs (308) and unknown, draft or case-study-off slugs (404); the
 * notFound()/redirect() below only cover a publish racing the proxy.
 */
export default function ProjectDetailPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    <Suspense fallback={null}>
      <DetailContent params={params} />
    </Suspense>
  );
}

async function DetailContent({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const [view, profile, settings] = await Promise.all([
    getProjectDetail(slug),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  if (view.kind === "redirect") permanentRedirect(`/projects/${view.to}`);
  if (view.kind === "missing") notFound();
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;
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
      {settings.seo.structuredDataEnabled ? (
        // PRJ-076: one CreativeWork per detail page (off with the SEO "Structured data" switch, OD-81).
        <JsonLd
          data={projectJsonLd(view.project, {
            url: canonicalUrl(`/projects/${view.project.slug}`, siteUrl),
            author: profile ? { name: profile.fullName, url: canonicalUrl("/", siteUrl) } : null,
          })}
        />
      ) : null}
      <main>
        <ProjectDetail project={view.project} next={view.next} />
        <HatchRow slot="detail-footer-divider" />
      </main>
    </>
  );
}
