import {
  readHomepageLayout,
  readSectionSummaries,
  SectionsEditor,
} from "@/features/sections";
import { requireAdminPage } from "@/features/admin-shell";
import { getDb } from "@/server/db/client";

export default async function AdminSectionsPage() {
  await requireAdminPage("/admin/sections");
  const [layout, summaries] = await Promise.all([
    readHomepageLayout(getDb()),
    readSectionSummaries(),
  ]);

  return <SectionsEditor initialLayout={layout} initialSummaries={summaries} />;
}

