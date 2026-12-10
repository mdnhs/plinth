import type { ReactNode } from "react";
import type { AdminPostListItem } from "../../schemas/post";
import { PostRow } from "./post-row";

/**
 * Card / Posts (`98:3220`, BLG-031, BLG-032): `card`, 1px `border`, radius xl, Shadow/sm, the rows and, while more
 * posts remain in the tab and search, the footer "+ N older posts · Load more" (`98:3310`: `surface-subtle`, top
 * stroke, padding 12/20, Label/Small `muted-foreground`; the button loads the next 20).
 */
export function PostList({
  items,
  meta,
  menu,
  remaining,
  loading,
  onLoadMore,
}: {
  items: AdminPostListItem[];
  meta: (item: AdminPostListItem) => string;
  menu: (item: AdminPostListItem) => ReactNode;
  remaining: number;
  loading: boolean;
  onLoadMore: () => void;
}) {
  return (
    <div
      data-slot="blog-list-card"
      className="flex flex-col overflow-hidden rounded-xl border border-border bg-card shadow-sm"
    >
      <ul data-slot="blog-list" aria-label="Posts" className="flex flex-col">
        {items.map((item) => (
          <PostRow key={item.id} item={item} meta={meta(item)} menu={menu(item)} />
        ))}
      </ul>
      {remaining > 0 ? (
        <div
          data-slot="blog-list-footer"
          className="flex items-start border-t border-border bg-surface-subtle py-space-3 pl-space-5"
        >
          <button
            type="button"
            data-slot="blog-load-more"
            disabled={loading}
            aria-busy={loading || undefined}
            onClick={onLoadMore}
            className="cursor-pointer rounded-xs text-label-small text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus disabled:cursor-wait"
          >
            {`+ ${remaining} older ${remaining === 1 ? "post" : "posts"} · Load more`}
          </button>
        </div>
      ) : null}
    </div>
  );
}
