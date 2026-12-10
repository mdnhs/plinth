import { requireAdminPage } from "@/features/admin-shell";
import { readBlogEditorContext } from "@/features/blog";
import { PostEditor } from "@/features/blog/client";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { getSiteSettings, readStoredSiteTimeZone } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

export const metadata = { title: "New post" };

/** `/admin/blog/new` (BLG-003, BLG-036): the empty editor; the first autosave creates the post (OD-190). */
export default async function NewPostPage() {
  await requireAdminPage("/admin/blog/new");
  const db = getDb();
  const [context, zone, profile, settings] = await Promise.all([
    readBlogEditorContext({ db }),
    readStoredSiteTimeZone(db),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  return (
    // Keyed per request: Next keeps a visited page mounted but hidden (Activity), so without a new key "Write a
    // post" would show the previous, already created post again.
    <PostEditor
      key={new Date().toISOString()}
      post={null}
      storage={context.storage}
      pinnedOther={context.pinnedOther}
      siteHost={new URL(getEnv().NEXT_PUBLIC_SITE_URL).host}
      ownerName={ownerIdentity(profile, settings.title).name}
      zone={zone}
    />
  );
}
