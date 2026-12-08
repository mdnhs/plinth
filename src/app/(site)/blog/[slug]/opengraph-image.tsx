import { cacheLife, cacheTag } from "next/cache";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { blogShareCard, getBlogPostSlugs, getBlogPostView, postSlugSchema } from "@/features/blog";
import { defaultOgImage, ogImageContentType, ogImageSize } from "@/features/seo";
import { getSiteSettings } from "@/features/site-settings";
import { cacheTags } from "@/server/cache";
import { getEnv } from "@/server/env";
import { fetchShareImage } from "@/server/share-image";
import type { ThemeAccent } from "@/shared/lib/theme";

export const size = ogImageSize;
export const contentType = ogImageContentType;

export async function generateStaticParams() {
  const slugs = await getBlogPostSlugs();
  return slugs.length > 0 ? slugs.map((slug) => ({ slug })) : [{ slug: "__none__" }];
}

/** The uploaded share image's bytes, cached with the blog and the storage settings (as the Projects route). */
async function uploadedImage(url: string): Promise<{ type: string; body: Uint8Array } | null> {
  "use cache";
  cacheTag(cacheTags.blog, cacheTags.siteSettings);
  const image = await fetchShareImage(url);
  // A timeout or a storage error is often transient: keep that fallback for minutes, not days.
  if (image) cacheLife("days");
  else cacheLife("minutes");
  return image;
}

/**
 * Share image of a post (BLG-075): the uploaded 1200x630 image when there is one, else a generated card with the
 * title, "<site host>/blog" and the accent. A slug without a public post (unknown, draft, scheduled ahead) answers
 * 404 like the page: this route is outside the proxy matcher. Rendered per request, like the page.
 */
export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  await connection();
  const { slug } = await params;
  // A segment that can never be a slug is a 404 before the cached read, so junk URLs add no cache entries.
  if (!postSlugSchema.safeParse(slug).success) notFound();
  const [view, settings] = await Promise.all([getBlogPostView(slug), getSiteSettings()]);
  if (view.kind !== "post") notFound();
  const { post } = view;
  if (post.ogImage) {
    const uploaded = await uploadedImage(post.ogImage);
    if (uploaded)
      return new Response(uploaded.body as BodyInit, {
        headers: { "content-type": uploaded.type },
      });
  }
  const card = blogShareCard(post.title, getEnv().NEXT_PUBLIC_SITE_URL);
  return defaultOgImage({
    getSettings: async () => ({ ...card, accent: settings.accent as ThemeAccent }),
  });
}
