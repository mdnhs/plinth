import { requireAdminPage } from "@/features/admin-shell";
import { adminListQuerySchema, readAdminPosts } from "@/features/blog";
import { BlogAdmin } from "@/features/blog/client";
import { readSiteTimeZone } from "@/features/site-settings";
import { getDb } from "@/server/db/client";

export const metadata = { title: "Blog" };

/**
 * `/admin/blog` (BLG-030..BLG-035, Figma `98:3032`): the uncached post list for the URL's tab and search (due
 * scheduled posts are promoted first, BLG-035).
 */
export default async function AdminBlogPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  await requireAdminPage("/admin/blog");
  const raw = await searchParams;
  const parsed = adminListQuerySchema.safeParse({
    tab: typeof raw.tab === "string" ? raw.tab : undefined,
    q: typeof raw.q === "string" ? raw.q : undefined,
  });
  const { tab, q } = parsed.success ? parsed.data : {};
  const db = getDb();
  const [list, zone] = await Promise.all([
    readAdminPosts({ tab, q }, new Date(), { db }),
    readSiteTimeZone(db),
  ]);
  return <BlogAdmin initial={list} zone={zone} now={new Date().toISOString()} />;
}
