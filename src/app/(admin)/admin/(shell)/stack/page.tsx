import { requireAdminPage } from "@/features/admin-shell";
import { readAdminTechStack } from "@/features/tech-stack";
import { TechStackAdmin } from "@/features/tech-stack/client";
import { getDb } from "@/server/db/client";

export const metadata = { title: "Tech stack" };

/** `/admin/stack` (TEC-030..TEC-044, Figma `97:2615`): the uncached groups, tiles and Display card, and the sheet. */
export default async function AdminStackPage() {
  await requireAdminPage("/admin/stack");
  const stack = await readAdminTechStack({ db: getDb() });
  return <TechStackAdmin initial={stack} />;
}
