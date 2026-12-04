import { AdminPageFrame, requireAdminPage } from "@/features/admin-shell";

export default async function AdminEducationPlaceholderPage() {
  await requireAdminPage("/admin/education");
  return <AdminPageFrame title="Education" />;
}

