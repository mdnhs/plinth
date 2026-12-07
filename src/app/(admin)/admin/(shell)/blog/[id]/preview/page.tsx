import { notFound } from "next/navigation";
import { requireAdminPage } from "@/features/admin-shell";
import { PostPreview, readAdminPost } from "@/features/blog";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { getSiteSettings, readSiteTimeZone } from "@/features/site-settings";
import { getDb } from "@/server/db/client";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata = { title: "Preview post", robots: { index: false, follow: false } };

/**
 * `/admin/blog/[id]/preview` (BLG-044, OD-203): the draft as the post page shows it, owner-only (the admin guard
 * redirects to sign-in), never cached (an uncached per-request read), `noindex`.
 */
export default async function PreviewPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/blog/${id}/preview`);
  if (!UUID.test(id)) notFound();
  const db = getDb();
  const [post, zone, profile, settings] = await Promise.all([
    readAdminPost(id, new Date(), { db }),
    readSiteTimeZone(db),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  if (!post) notFound();
  const owner = ownerIdentity(profile, settings.title);
  return <PostPreview post={post} zone={zone} authorName={owner.name} />;
}
