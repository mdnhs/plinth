import Link from "next/link";
import { EmptyState } from "@/shared/ui/empty-state";

/** An unknown post id (BLG-036): the admin not-found with a link back to the list. */
export default function PostNotFound() {
  return (
    <div data-slot="blog-not-found" className="mx-auto w-full max-w-[520px] pt-space-10">
      <EmptyState
        icon="note-edit"
        title="This post no longer exists"
        action={
          <Link
            href="/admin/blog"
            className="inline-flex items-center justify-center gap-space-2 rounded-md border border-input bg-background px-space-4 py-space-2-5 text-label-small text-foreground outline-none hover:bg-accent focus-visible:ring-focus"
          >
            All posts
          </Link>
        }
      />
    </div>
  );
}
