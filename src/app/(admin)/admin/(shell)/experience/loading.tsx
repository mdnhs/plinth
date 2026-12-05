import { AdminSkeletonList } from "@/features/admin-shell";

/** Loading for the Experience list and editor (EXP-033): steady skeleton rows, no spinner. */
export default function AdminExperienceLoading() {
  return <AdminSkeletonList rows={3} />;
}
