import { requireAdminPage } from "@/features/admin-shell";
import { readAdminTestimonials } from "@/features/testimonials";
import { TestimonialsAdmin } from "@/features/testimonials/client";
import { getDb } from "@/server/db/client";

export const metadata = { title: "Testimonials" };

/**
 * `/admin/testimonials` (TST-030..TST-038; undrawn, OD-231: the Education `97:2996` look): the uncached list and the
 * side-sheet editor. A failed read reaches the admin error boundary (TST-032).
 */
export default async function AdminTestimonialsPage() {
  await requireAdminPage("/admin/testimonials");
  const list = await readAdminTestimonials({ db: getDb() });
  return <TestimonialsAdmin initial={list} />;
}
