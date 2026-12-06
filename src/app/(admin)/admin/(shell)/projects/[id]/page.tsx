import { notFound } from "next/navigation";
import { requireAdminPage } from "@/features/admin-shell";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { readAdminProject, readProjectEditorContext } from "@/features/projects";
import { ProjectEditor } from "@/features/projects/client";
import { getSiteSettings } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata = { title: "Edit project" };

/** `/admin/projects/[id]` (PRJ-037..PRJ-044, Figma `163:6719`): the uncached draft state of one project. */
export default async function EditProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/projects/${id}`);
  if (!UUID.test(id)) notFound();
  const db = getDb();
  const [project, context, profile, settings] = await Promise.all([
    readAdminProject(id, { db }),
    readProjectEditorContext(id, { db }),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  if (!project) notFound();
  return (
    <ProjectEditor
      key={project.id}
      project={project}
      siteHost={new URL(getEnv().NEXT_PUBLIC_SITE_URL).host}
      ownerName={ownerIdentity(profile, settings.title).name}
      stackPool={context.stackPool}
      categories={context.categories}
      featuredOthers={context.featuredOthers}
      now={new Date().toISOString()}
    />
  );
}
