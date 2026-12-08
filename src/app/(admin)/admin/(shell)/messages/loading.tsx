import { AdminSkeletonList } from "@/features/admin-shell";

// The page reads uncached, per-request data: its own boundary keeps sibling navigations instant (ADM-009).
/** Loading for the Messages inbox (MSG-058): steady skeleton rows, no spinner. */
export default function AdminMessagesLoading() {
  return <AdminSkeletonList rows={4} />;
}
