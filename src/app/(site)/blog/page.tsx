import { Suspense } from "react";
import {
  BlogEmptyState,
  BlogFilter,
  BlogFilterView,
  BlogList,
  BlogListContent,
  BlogPageHeader,
  blogJsonLd,
  getBlogListPage,
} from "@/features/blog";
import { getContactHref } from "@/features/pages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";
import { getHomepageLayout, listIntroOf, SECTION_META } from "@/features/sections";
import { buildMetadata, canonicalUrl, JsonLd } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";
import { HatchRow, PageRow } from "@/shared/ui/page-row";

async function blogCopy() {
  const layout = await getHomepageLayout();
  const entry = layout.sections.find((s) => s.type === "blog");
  // OD-104 / OD-206: the section label as title; the list intro, else the home intro, as the lead.
  return {
    title: entry?.title ?? SECTION_META.blog.label,
    intro: entry ? listIntroOf(entry) : undefined,
  };
}

export async function generateMetadata() {
  const [{ title, intro }, view] = await Promise.all([blogCopy(), getBlogListPage()]);
  // BLG-075: canonical `/blog` for every filtered or paged view (the query is never part of it).
  const metadata = await buildMetadata({ path: "/blog", title, description: intro });
  // BLG-066: an empty list answers 200 but is kept out of search results.
  return view.rows.length === 0
    ? { ...metadata, robots: { index: false, follow: true } }
    : metadata;
}

/**
 * `/blog` (BLG-064..BLG-067, BLG-071): Figma 1920 `63:923`, 1440 `2019:3077`, 768 `73:1237`, 390 `65:4803`. The
 * navbar row, the page header with the tag chips, the paged list (6 rows, pagination), the hatch divider. Static:
 * tagged cached reads only; the island filters and pages the prerendered rows in the browser (`?tag=`, `?page=`).
 * With no public post: the header without chips and the `Blog / Empty` state (200, `noindex`).
 */
export default async function BlogPage() {
  const [view, copy, profile, settings] = await Promise.all([
    getBlogListPage(),
    blogCopy(),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  const { rows, tags } = view;
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;
  return (
    <>
      {profile ? (
        <HomeTopBar
          profile={toNavbarProfile(profile)}
          // MSG-043: Contact Me follows the contact link (the Contact page, or the home section).
          contactHref={(await getContactHref()) ?? undefined}
          resumeHref={profile.resumeUrl}
          hideMissingResume
          tabletPadding={24}
        />
      ) : null}
      {settings.seo.structuredDataEnabled && rows.length > 0 ? (
        // BLG-076: one Blog with the posts of page 1 (off with the SEO "Structured data" switch, OD-81).
        <JsonLd
          data={blogJsonLd(
            view.firstPage,
            { url: canonicalUrl("/", siteUrl), name: settings.title },
            copy.title,
          )}
        />
      ) : null}
      <main>
        <BlogPageHeader title={copy.title} intro={copy.intro}>
          {tags.length >= 2 ? (
            // nuqs reads the URL in the browser: the prerendered fallback shows "All" until the island hydrates.
            <Suspense fallback={<BlogFilterView tags={tags} active={null} />}>
              <BlogFilter tags={tags} />
            </Suspense>
          ) : null}
        </BlogPageHeader>
        <PageRow slot="blog-list" className="px-space-5 pt-space-2 pb-space-6 md:px-space-8">
          {rows.length === 0 ? (
            <div className="py-space-6">
              <BlogEmptyState />
            </div>
          ) : (
            <Suspense fallback={<BlogListContent rows={rows} tag={null} page={1} />}>
              <BlogList posts={rows} />
            </Suspense>
          )}
        </PageRow>
        <HatchRow slot="blog-list-divider" />
      </main>
    </>
  );
}
