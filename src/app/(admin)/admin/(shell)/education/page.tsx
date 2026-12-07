import { requireAdminPage } from "@/features/admin-shell";
import { readAdminEducationList } from "@/features/education";
import { EducationAdmin } from "@/features/education/client";
import { getDb } from "@/server/db/client";

export const metadata = { title: "Education" };

/** `/admin/education` (EDU-030..EDU-038, Figma `97:2996`): the uncached entry list and the side-sheet editor. */
export default async function AdminEducationPage() {
  await requireAdminPage("/admin/education");
  const list = await readAdminEducationList({ db: getDb() });
  return <EducationAdmin initial={list} />;
}
