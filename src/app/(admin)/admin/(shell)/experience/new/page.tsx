import { requireAdminPage } from "@/features/admin-shell";
import { readExperienceEditorContext } from "@/features/experience";
import { ExperienceEditor } from "@/features/experience/client";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { getSiteSettings } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

export const metadata = { title: "New experience" };

/** `/admin/experience/new` (EXP-034): the empty editor; the first save creates the role (EXP-003). */
export default async function NewExperiencePage() {
  await requireAdminPage("/admin/experience/new");
  const [context, profile, settings] = await Promise.all([
    readExperienceEditorContext(getDb(), null),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  const now = new Date().toISOString();
  return (
    // Keyed per request: Next keeps a visited page mounted but hidden (Activity), so without a new key "Add
    // experience" would show the previous, already created role again (EXP-034).
    <ExperienceEditor
      key={now}
      role={null}
      storage={context.storage}
      siteHost={new URL(getEnv().NEXT_PUBLIC_SITE_URL).host}
      ownerName={ownerIdentity(profile, settings.title).name}
      skillPool={context.skillPool}
      now={now}
    />
  );
}
