import { AdminPageFrame, requireAdminPage } from "@/features/admin-shell";

export default async function AdminStackPlaceholderPage() {
  await requireAdminPage("/admin/stack");
  return <AdminPageFrame title="Tech stack" />;
}

