import { requireAdminPage } from "@/features/admin-shell";
import { readAdminPages } from "@/features/pages";
import { PagesAdmin } from "@/features/pages/client";
import { getDb } from "@/server/db/client";

export const metadata = { title: "Pages" };

/** `/admin/pages` (PGS-031, PGS-032, PGS-050): the four pages and the Footer card, read uncached. */
export default async function AdminPagesPage() {
  await requireAdminPage("/admin/pages");
  const overview = await readAdminPages({ db: getDb() });
  return <PagesAdmin initial={overview} year={new Date().getUTCFullYear()} />;
}
