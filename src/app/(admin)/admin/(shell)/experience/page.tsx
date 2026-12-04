import { AdminPageFrame, requireAdminPage } from "@/features/admin-shell";

export default async function AdminExperiencePlaceholderPage() {
  await requireAdminPage("/admin/experience");
  return <AdminPageFrame title="Experience" />;
}

