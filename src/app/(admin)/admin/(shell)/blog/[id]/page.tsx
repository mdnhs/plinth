import { notFound } from "next/navigation";
import { requireAdminPage } from "@/features/admin-shell";
import { readAdminPost } from "@/features/blog";
import { PostEditor } from "@/features/blog/client";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { getSiteSettings, readStoredSiteTimeZone } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata = { title: "Edit post" };

/** `/admin/blog/[id]` (BLG-036..BLG-046, Figma `98:3312`): the uncached editor state of one post. */
export default async function EditPostPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  await requireAdminPage(`/admin/blog/${id}`);
  if (!UUID.test(id)) notFound();
  const { focus } = await searchParams;
  const db = getDb();
  const [post, zone, profile, settings] = await Promise.all([
    readAdminPost(id, new Date(), { db }),
    readStoredSiteTimeZone(db),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  if (!post) notFound();
  return (
    <PostEditor
      key={post.id}
      post={post}
      storage={{ configured: post.storageConfigured, publicBaseUrl: post.storagePublicBaseUrl }}
      siteHost={new URL(getEnv().NEXT_PUBLIC_SITE_URL).host}
      ownerName={ownerIdentity(profile, settings.title).name}
      zone={zone}
      focus={typeof focus === "string" ? focus : null}
    />
  );
}
