import { AdminSkeletonList } from "@/features/admin-shell";

/** Route-level loading skeleton (ADM-009: every admin page folder has its own boundary). */
export default function AdminMissingLoading() {
  return <AdminSkeletonList rows={4} />;
}
