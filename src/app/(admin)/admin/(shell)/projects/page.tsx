import { requireAdminPage } from "@/features/admin-shell";
import { readAdminProjectList } from "@/features/projects";
import { ProjectList } from "@/features/projects/client";
import { getDb } from "@/server/db/client";

export const metadata = { title: "Projects" };

/** `/admin/projects` (PRJ-030..PRJ-036, Figma `94:1950`): the uncached project list with drafts. */
export default async function AdminProjectsPage() {
  await requireAdminPage("/admin/projects");
  const list = await readAdminProjectList({ db: getDb() });
  return <ProjectList initial={list} now={new Date().toISOString()} />;
}
