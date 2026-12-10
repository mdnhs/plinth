import { BlogListSkeleton } from "@/features/blog";
import { PageRow } from "@/shared/ui/page-row";

/** `/blog` loading state (BLG-067): six skeleton rows in the list column, no spinner. */
export default function BlogLoading() {
  return (
    <main aria-busy="true" aria-label="Loading posts">
      <PageRow slot="blog-loading" className="px-space-5 pt-space-2 pb-space-6 md:px-space-8">
        <BlogListSkeleton />
      </PageRow>
    </main>
  );
}
