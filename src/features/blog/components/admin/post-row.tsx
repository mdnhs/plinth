import Link from "next/link";
import type { ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { StatusBadge } from "@/shared/ui/status-badge";
import { listRowAction, listRowCaption } from "../../lib/admin";
import type { AdminPostListItem } from "../../schemas/post";

/**
 * One post row of the list card (BLG-031, `98:3221` / `98:3245` / `98:3289`): padding 16/16/16/20, gap 16, bottom
 * stroke; the stack (title row with the "Pinned" pill, excerpt, meta; gap 4), the 110-wide status column and the row
 * actions (Edit and ⋯, 44px, gap 4; "Continue writing →" for a never-published draft). The title is a link stretched
 * over the row; the actions sit above it.
 */
export function PostRow({
  item,
  meta,
  menu,
}: {
  item: AdminPostListItem;
  meta: string;
  /** The ⋯ menu (Edit and More rows only). */
  menu: ReactNode;
}) {
  const href = `/admin/blog/${item.id}`;
  const title = item.title || "Untitled post";
  const caption = listRowCaption(item);
  const action = listRowAction(item);
  return (
    <li
      data-slot="blog-row"
      data-status={item.status}
      className="relative flex items-center gap-space-4 border-b border-border py-space-4 pr-space-4 pl-space-5 last:border-b-0 hover:bg-surface-subtle"
    >
      <div
        data-slot="blog-row-stack"
        className="flex min-w-px flex-1 flex-col gap-space-1 overflow-hidden"
      >
        <div data-slot="blog-row-title-row" className="flex min-w-0 items-center gap-space-2">
          {item.pinned && item.status === "published" ? (
            <span
              data-slot="blog-row-pinned"
              className="min-w-[52px] shrink-0 rounded-xs bg-success-subtle px-space-1-5 py-space-0-5 text-center text-label-xsmall leading-4 text-brand-foreground"
            >
              Pinned
            </span>
          ) : null}
          <Link
            href={href}
            data-slot="blog-row-title"
            className="truncate rounded-xs text-label-strong text-foreground outline-none after:absolute after:inset-0 after:content-[''] focus-visible:ring-focus"
          >
            {title}
          </Link>
        </div>
        {item.excerpt ? (
          <p
            data-slot="blog-row-excerpt"
            className="truncate text-caption leading-4 text-muted-foreground"
          >
            {item.excerpt}
          </p>
        ) : (
          <p
            data-slot="blog-row-excerpt"
            className="truncate text-caption leading-4 text-destructive"
          >
            No excerpt yet
          </p>
        )}
        <p
          data-slot="blog-row-meta"
          className="truncate text-caption leading-4 text-muted-foreground"
        >
          {meta}
        </p>
      </div>
      <div
        data-slot="blog-row-status"
        className="flex min-h-[22px] w-[110px] shrink-0 flex-col items-start gap-space-1"
      >
        <StatusBadge status={item.status} />
        {caption ? (
          <span data-slot="blog-row-caption" className="text-caption text-muted-foreground">
            {caption}
          </span>
        ) : null}
      </div>
      <div data-slot="blog-row-actions" className="relative z-10 flex shrink-0 gap-space-1">
        {action === "continue" ? (
          <Link
            href={href}
            data-slot="blog-row-continue"
            className="inline-flex min-w-[161px] items-center justify-center gap-space-2 rounded-md border border-input bg-background px-space-4 py-space-2-5 text-label-small text-foreground outline-none hover:bg-accent focus-visible:ring-focus active:bg-border"
          >
            Continue writing
            <Icon name="arrow-right-02" size={16} />
          </Link>
        ) : (
          <>
            <Link
              href={href}
              aria-label={`Edit ${title}`}
              data-slot="blog-row-edit"
              className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-input bg-background text-foreground outline-none hover:bg-accent focus-visible:ring-focus active:bg-border"
            >
              <Icon name="pencil-edit-02" size={22} />
            </Link>
            {menu}
          </>
        )}
      </div>
    </li>
  );
}
