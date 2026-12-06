import { requireAdminPage } from "@/features/admin-shell";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { readProjectEditorContext } from "@/features/projects";
import { ProjectEditor } from "@/features/projects/client";
import { getSiteSettings } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

export const metadata = { title: "New project" };

/** `/admin/projects/new` (PRJ-037): the empty editor; the first save creates the project (PRJ-003). */
export default async function NewProjectPage() {
  await requireAdminPage("/admin/projects/new");
  const [context, profile, settings] = await Promise.all([
    readProjectEditorContext(null, { db: getDb() }),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  const now = new Date().toISOString();
  return (
    // Keyed per request: Next keeps a visited page mounted but hidden (Activity), so without a new key "Add
    // project" would show the previous, already created project again.
    <ProjectEditor
      key={now}
      project={null}
      storage={context.storage}
      siteHost={new URL(getEnv().NEXT_PUBLIC_SITE_URL).host}
      ownerName={ownerIdentity(profile, settings.title).name}
      stackPool={context.stackPool}
      categories={context.categories}
      featuredOthers={context.featuredOthers}
      now={now}
    />
  );
}
