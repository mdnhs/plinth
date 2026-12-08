import { notFound } from "next/navigation";
import { requireAdminPage } from "@/features/admin-shell";
import { getContactHref, isPageKey, readAdminPages } from "@/features/pages";
import { PageEditor } from "@/features/pages/client";
import { getDb } from "@/server/db/client";

const TITLES = {
  about: "Edit About",
  privacy: "Edit Privacy Policy",
  terms: "Edit Terms",
  not_found: "Edit Not found page",
} as const;

export async function generateMetadata({ params }: { params: Promise<{ key: string }> }) {
  const { key } = await params;
  return { title: isPageKey(key) ? TITLES[key] : "Page not found" };
}

/** `/admin/pages/[key]` (PGS-033..PGS-037, PGS-051): one page's editor; any other key is the admin 404. */
export default async function AdminPageEditorPage({
  params,
}: {
  params: Promise<{ key: string }>;
}) {
  const { key } = await params;
  await requireAdminPage(`/admin/pages/${key}`);
  if (!isPageKey(key)) notFound();
  const [overview, contactHref] = await Promise.all([
    readAdminPages({ db: getDb() }),
    key === "not_found" ? getContactHref() : Promise.resolve(null),
  ]);
  const page = overview.pages.find((p) => p.key === key);
  if (!page) notFound();
  return (
    <PageEditor
      key={page.key}
      page={page}
      storage={{ configured: overview.storageConfigured, mediaBaseUrl: overview.mediaBaseUrl }}
      contactHref={contactHref}
    />
  );
}
