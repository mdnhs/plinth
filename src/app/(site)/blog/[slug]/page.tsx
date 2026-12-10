import { connection } from "next/server";
import { notFound, permanentRedirect } from "next/navigation";
import { Suspense } from "react";
import {
  blogPostingJsonLd,
  getBlogPostSlugs,
  getBlogPostView,
  MorePosts,
  PostBody,
  PostHeader,
  publicMeta,
  ShareRow,
} from "@/features/blog";
import { getContactHref } from "@/features/pages";
import { getPublishedProfile, HomeTopBar, toNavbarProfile } from "@/features/profile";
import { buildMetadata, canonicalUrl, JsonLd } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { getEnv } from "@/server/env";
import { HatchRow } from "@/shared/ui/page-row";

export async function generateStaticParams() {
  const slugs = await getBlogPostSlugs();
  // Next needs at least one entry to prerender the shell; the proxy answers an unknown slug with a 404 first.
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const [view, profile] = await Promise.all([getBlogPostView(slug), getPublishedProfile()]);
  if (view.kind !== "post") return buildMetadata({ path: `/blog/${slug}` });
  const { post } = view;
  const fullName = profile?.fullName ?? "";
  // BLG-075: the meta title, else "<Title> · <Full name>"; the meta description, else the excerpt.
  const title = post.metaTitle || [post.title, fullName].filter(Boolean).join(" · ");
  const metadata = await buildMetadata({
    path: `/blog/${post.slug}`,
    title,
    description: post.metaDescription || post.excerpt,
    type: "article",
    ...(post.ogImage ? { image: post.ogImage } : {}),
  });
  return {
    ...metadata,
    // An absolute title: the "<Title> · <Full name>" rule already names the owner.
    title: { absolute: title },
    openGraph: {
      ...metadata.openGraph,
      type: "article" as const,
      publishedTime: post.publishedAt,
      tags: post.tags,
    },
  };
}

/**
 * `/blog/[slug]` (BLG-068..BLG-071): Figma 1920 `63:814`, 1440 `2019:3149`, 768 `73:1120`, 390 `65:4686`. The layout
 * and navbar shell is prerendered (`generateStaticParams` for the public slugs); the post renders per request from the
 * tagged cached read, as the Projects detail page does. The proxy has already answered old slugs (308) and unknown,
 * draft or not-yet-due slugs (404); the notFound()/redirect() below only cover a write racing the proxy.
 */
export default function BlogPostPage({ params }: { params: Promise<{ slug: string }> }) {
  return (
    // The prerendered shell already holds the site footer (Pages, PGS-060): a viewport-high placeholder keeps it below
    // the fold while the post streams in, so it never shifts in view (BLG-088, CLS 0).
    <Suspense fallback={<div aria-hidden="true" className="min-h-dvh" />}>
      <PostContent params={params} />
    </Suspense>
  );
}

async function PostContent({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  const [view, profile, settings] = await Promise.all([
    getBlogPostView(slug),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  if (view.kind === "redirect") permanentRedirect(`/blog/${encodeURIComponent(view.to)}`);
  if (view.kind === "missing") notFound();
  const { post, more, zone } = view;
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;
  const url = canonicalUrl(`/blog/${post.slug}`, siteUrl);
  const cover = post.cover?.variants.find((v) => v.width === 1600) ?? post.cover?.variants.at(-1);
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
      {settings.seo.structuredDataEnabled ? (
        // BLG-076: one BlogPosting per post page (off with the SEO "Structured data" switch, OD-81).
        <JsonLd
          data={blogPostingJsonLd(
            post,
            profile ? { name: profile.fullName, url: canonicalUrl("/", siteUrl) } : null,
            { url: canonicalUrl("/", siteUrl), name: settings.title },
          )}
        />
      ) : null}
      <main>
        <article aria-labelledby="post-title" data-slot="post">
          <PostHeader
            post={{
              title: post.title,
              excerpt: post.excerpt,
              meta: publicMeta(post, zone, post.tags[0] ?? null),
              cover: cover ? { src: cover.url, width: cover.width, height: cover.height } : null,
              coverAlt: post.coverAlt,
            }}
            author={
              profile
                ? {
                    name: profile.fullName,
                    avatar: profile.avatarUrl
                      ? { src: profile.avatarUrl, width: 128, height: 128, alt: "" }
                      : null,
                  }
                : null
            }
          />
          <HatchRow slot="post-divider" />
          <PostBody body={post.body} mediaBaseUrl={post.mediaBaseUrl}>
            <ShareRow url={url} />
          </PostBody>
        </article>
        {more.length > 0 ? <MorePosts posts={more} /> : null}
        <HatchRow slot="post-footer-divider" />
      </main>
    </>
  );
}
