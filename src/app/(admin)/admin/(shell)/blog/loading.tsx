import { AdminSkeletonList } from "@/features/admin-shell";

/** Loading for the Blog list and editor (BLG-034): steady skeleton rows, no spinner. */
export default function AdminBlogLoading() {
  return <AdminSkeletonList rows={4} />;
}
