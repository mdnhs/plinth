import { AdminSkeletonList } from "@/features/admin-shell";

/** Loading for the Education list (EDU-032, the `101:4522` look): steady skeleton rows, no spinner. */
export default function AdminEducationLoading() {
  return <AdminSkeletonList rows={3} />;
}
