import { AdminSkeletonList } from "@/features/admin-shell";

/** Loading for the Projects list and editor (PRJ-036): steady skeleton rows, no spinner. */
export default function AdminProjectsLoading() {
  return <AdminSkeletonList rows={3} />;
}
