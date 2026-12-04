import { AdminPageFrame, requireAdminPage } from "@/features/admin-shell";

export default async function AdminProjectsPlaceholderPage() {
  await requireAdminPage("/admin/projects");
  return <AdminPageFrame title="Projects" />;
}

