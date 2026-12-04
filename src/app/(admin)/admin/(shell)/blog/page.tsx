import { AdminPageFrame, requireAdminPage } from "@/features/admin-shell";

export default async function AdminBlogPlaceholderPage() {
  await requireAdminPage("/admin/blog");
  return <AdminPageFrame title="Blog" />;
}

