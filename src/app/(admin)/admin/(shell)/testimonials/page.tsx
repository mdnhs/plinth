import { AdminPageFrame, requireAdminPage } from "@/features/admin-shell";

/**
 * Placeholder in the shell template `90:817` (ADM-012) so the Testimonials nav item (TST-052) never 404s; the list
 * and its editor sheet replace it in Task 4 (TST-030).
 */
export default async function AdminTestimonialsPlaceholderPage() {
  await requireAdminPage("/admin/testimonials");
  return <AdminPageFrame title="Testimonials" />;
}
