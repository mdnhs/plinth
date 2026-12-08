import { AdminSkeletonList } from "@/features/admin-shell";

/** Loading for the Testimonials list (TST-032, OD-237, the `101:4522` look): steady skeleton rows, no spinner. */
export default function AdminTestimonialsLoading() {
  return <AdminSkeletonList rows={3} />;
}
