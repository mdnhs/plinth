import { AdminSkeletonList } from "@/features/admin-shell";

/** Loading for the Pages list (PGS-037, the `101:4522` look): steady skeleton rows, no spinner. */
export default function AdminPagesLoading() {
  return <AdminSkeletonList rows={4} />;
}
