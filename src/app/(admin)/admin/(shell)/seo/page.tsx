import { requireAdminPage } from "@/features/admin-shell";
import { getSeoDashboardData, SeoDashboard } from "@/features/seo";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

export default async function AdminSeoPage() {
  await requireAdminPage("/admin/seo");
  const data = await getSeoDashboardData(getDb());
  const siteUrl = getEnv().NEXT_PUBLIC_SITE_URL;
  const siteDomain = new URL(siteUrl).host;

  return <SeoDashboard initialData={data} siteUrl={siteUrl} siteDomain={siteDomain} />;
}

