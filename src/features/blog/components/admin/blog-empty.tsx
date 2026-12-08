import Link from "next/link";
import { EmptyState } from "@/shared/ui/empty-state";
import { Icon } from "@/shared/ui/icon/icon";
import { emptyListCopy } from "../../lib/admin";
import type { AdminTab } from "../../schemas/post";

/**
 * The list's empty states (BLG-034, OD-197, the shared `EmptyState` of `101:4484`): the first run with Write a
 * post (520 wide, centred), an empty tab, or no search match.
 */
export function BlogEmpty({ tab, query, total }: { tab: AdminTab; query: string; total: number }) {
  const copy = emptyListCopy(tab, query, total);
  if (copy.firstRun) {
    return (
      <div data-slot="blog-first-run" className="mx-auto w-full max-w-[520px]">
        <EmptyState
          icon="note-edit"
          title={copy.title}
          description={copy.description}
          action={
            <Link
              href="/admin/blog/new"
              className="inline-flex items-center justify-center gap-space-2 rounded-md bg-primary px-space-4 py-space-2-5 text-label-small text-primary-foreground outline-none hover:bg-primary-hover focus-visible:ring-focus active:bg-primary-pressed"
            >
              <Icon name="pencil-edit-02" size={16} />
              Write a post
            </Link>
          }
        />
      </div>
    );
  }
  return (
    <div data-slot="blog-empty">
      <EmptyState icon={query.trim() ? "search-01" : "note-edit"} title={copy.title} />
    </div>
  );
}
