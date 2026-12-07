import { AdminSkeletonList } from "@/features/admin-shell";

// The page reads uncached, per-request data: its own boundary keeps sibling navigations instant (ADM-009).
/** Loading for the Tech stack page (TEC-037, OD-182): steady skeleton rows, no spinner. */
export default function AdminStackLoading() {
  return <AdminSkeletonList rows={3} />;
}
