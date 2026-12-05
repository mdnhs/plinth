import { requireAdminPage } from "@/features/admin-shell";
import { readAdminExperienceList } from "@/features/experience";
import { ExperienceList } from "@/features/experience/client";
import { getDb } from "@/server/db/client";

export const metadata = { title: "Experience" };

/** `/admin/experience` (EXP-030..EXP-033, Figma `92:1451`): the uncached role list with drafts. */
export default async function AdminExperiencePage() {
  await requireAdminPage("/admin/experience");
  const list = await readAdminExperienceList({ db: getDb() });
  return <ExperienceList initial={list} now={new Date().toISOString()} />;
}
