import { AdminSkeletonList } from "@/features/admin-shell";

/** Route-level loading skeleton (`ADM-047`, `ADM-062`, Figma `101:4522`): steady rows, no spinner. */
export default function AdminShellLoading() {
  return <AdminSkeletonList rows={4} />;
}
