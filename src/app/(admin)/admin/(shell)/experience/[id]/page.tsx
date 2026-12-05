import { notFound } from "next/navigation";
import { requireAdminPage } from "@/features/admin-shell";
import { readAdminExperience, readExperienceEditorContext } from "@/features/experience";
import { ExperienceEditor } from "@/features/experience/client";
import { getPublishedProfile, ownerIdentity } from "@/features/profile";
import { getSiteSettings } from "@/features/site-settings";
import { getDb } from "@/server/db/client";
import { getEnv } from "@/server/env";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const metadata = { title: "Edit experience" };

/** `/admin/experience/[id]` (EXP-034..EXP-043, Figma `2062:8518`): the uncached draft state of one role. */
export default async function EditExperiencePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await requireAdminPage(`/admin/experience/${id}`);
  if (!UUID.test(id)) notFound();
  const db = getDb();
  const [role, context, profile, settings] = await Promise.all([
    readAdminExperience(id, { db }),
    readExperienceEditorContext(db, id),
    getPublishedProfile(),
    getSiteSettings(),
  ]);
  if (!role) notFound();
  return (
    <ExperienceEditor
      key={role.id}
      role={role}
      siteHost={new URL(getEnv().NEXT_PUBLIC_SITE_URL).host}
      ownerName={ownerIdentity(profile, settings.title).name}
      skillPool={context.skillPool}
      now={new Date().toISOString()}
    />
  );
}
