import { AdminPageFrame, requireAdminPage } from "@/features/admin-shell";

export default async function AdminMessagesPlaceholderPage() {
  await requireAdminPage("/admin/messages");
  return <AdminPageFrame title="Messages" />;
}

