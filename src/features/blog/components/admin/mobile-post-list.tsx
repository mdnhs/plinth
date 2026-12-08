// client: the segmented filter, the search row and the actions sheet of the mobile post list (BLG-050, BLG-051)
"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { StatusBadge } from "@/shared/ui/status-badge";
import { listRowCaption } from "../../lib/admin";
import type { AdminPostCounts, AdminPostListItem, AdminTab } from "../../schemas/post";
import { MobileActionsSheet } from "./mobile-actions-sheet";
import type { PostAction, RowMenuPost } from "./row-menu";

export type MobilePostListProps = {
  items: AdminPostListItem[];
  counts: AdminPostCounts;
  tab: AdminTab;
  onTabChange: (tab: AdminTab) => void;
  query: string;
  onQueryChange: (query: string) => void;
  /** The search row is open (the app bar's search icon, or a `?q=` in the URL). */
  searchOpen: boolean;
  meta: (item: AdminPostListItem) => string;
  /** The actions sheet's `Status · date`. */
  subtitle: (item: AdminPostListItem) => string;
  remaining: number;
  loading: boolean;
  onLoadMore: () => void;
  /** The shared empty state, shown in a card. */
  empty: ReactNode;
  onDone: (action: PostAction) => void;
  onReload: () => void;
};

/** The search row's id (the app bar search icon's `aria-controls`). */
export const MOBILE_SEARCH_ID = "blog-mobile-search";

const menuPost = (item: AdminPostListItem): RowMenuPost => ({
  id: item.id,
  title: item.title,
  status: item.status,
  version: item.version,
  slug: item.slug,
  hasDraft: item.hasDraft,
});

/**
 * Mobile — Blog (BLG-050; undrawn, OD-198): the segmented filter `All · N / Published · N / Scheduled · N /
 * Drafts · N` (`?tab=`; it scrolls sideways when it does not fit 358), the search row behind the app bar's search
 * icon (`?q=`), one card per post in the Projects mobile card look (`109:5128`: `card`, 1px `border`, radius xl,
 * padding 10/8/10/14, gap 12; no thumbnail): the stack (gap 4) with the "Pinned" pill and the title (Label/Strong,
 * two lines), the meta (Caption `muted-foreground`), the Status badge with "Unpublished changes"; the 40px ⋯ opening
 * the actions sheet (BLG-051). The title link covers the card. "Load more" as BLG-032.
 */
export function MobilePostList({
  items,
  counts,
  tab,
  onTabChange,
  query,
  onQueryChange,
  searchOpen,
  meta,
  subtitle,
  remaining,
  loading,
  onLoadMore,
  empty,
  onDone,
  onReload,
}: MobilePostListProps) {
  const [sheetFor, setSheetFor] = useState<string | null>(null);
  // The ⋯ button that opened the sheet, so closing it returns focus there.
  const sheetOpener = useRef<HTMLElement | null>(null);
  const sheetItem = items.find((i) => i.id === sheetFor) ?? null;
  const filterRef = useRef<HTMLDivElement>(null);

  // The chosen segment stays in view when the filter scrolls sideways.
  useEffect(() => {
    filterRef.current
      ?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"]')
      ?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [tab]);

  return (
    <div data-testid="blog-mobile-list" className="flex flex-col gap-space-4">
      {searchOpen ? (
        <div id={MOBILE_SEARCH_ID} data-slot="blog-mobile-search">
          <SearchField
            autoFocus
            value={query}
            onChange={onQueryChange}
            placeholder="Search posts…"
            label="Search posts"
          />
        </div>
      ) : null}
      {/* 2px above and below so the segments' 44px hit areas are not clipped by the sideways scroll. */}
      <div
        ref={filterRef}
        data-slot="blog-mobile-filter"
        className="-my-0.5 overflow-x-auto py-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&_[role=radio]]:flex-none [&_[role=radiogroup]]:w-max [&_[role=radiogroup]]:min-w-full [&_[role=radio]]:grow"
      >
        <SegmentedControl
          label="Filter posts"
          value={tab}
          onValueChange={(v) => onTabChange(v as AdminTab)}
          options={[
            { value: "all", label: `All · ${counts.all}` },
            { value: "published", label: `Published · ${counts.published}` },
            { value: "scheduled", label: `Scheduled · ${counts.scheduled}` },
            { value: "drafts", label: `Drafts · ${counts.drafts}` },
          ]}
        />
      </div>

      {items.length > 0 ? (
        <ul aria-label="Posts" className="flex flex-col gap-space-4">
          {items.map((item) => {
            const title = item.title || "Untitled post";
            const caption = listRowCaption(item);
            return (
              <li
                key={item.id}
                data-testid="blog-mobile-card"
                data-slot="blog-mobile-card"
                data-status={item.status}
                className="relative flex items-center gap-space-3 rounded-xl border border-border bg-card py-space-2-5 pr-space-2 pl-[14px] has-[a:focus-visible]:ring-focus"
              >
                <div
                  data-slot="blog-mobile-card-stack"
                  className="flex min-w-px flex-1 flex-col items-start gap-space-1"
                >
                  {item.pinned && item.status === "published" ? (
                    <span
                      data-slot="blog-mobile-card-pinned"
                      className="min-w-[52px] shrink-0 rounded-xs bg-success-subtle px-space-1-5 py-space-0-5 text-center text-label-xsmall leading-4 text-brand-foreground"
                    >
                      Pinned
                    </span>
                  ) : null}
                  <Link
                    href={`/admin/blog/${item.id}`}
                    data-slot="blog-mobile-card-title"
                    className="line-clamp-2 max-w-full text-label-strong leading-[19px] break-words text-foreground outline-none after:absolute after:inset-0 after:rounded-xl"
                  >
                    {title}
                  </Link>
                  <span
                    data-slot="blog-mobile-card-meta"
                    className="max-w-full truncate text-caption leading-4 text-muted-foreground"
                  >
                    {meta(item)}
                  </span>
                  <span className="flex max-w-full items-center gap-space-2">
                    <StatusBadge status={item.status} />
                    {caption ? (
                      <span
                        data-slot="blog-mobile-card-caption"
                        className="truncate text-caption leading-4 text-muted-foreground"
                      >
                        {caption}
                      </span>
                    ) : null}
                  </span>
                </div>
                <button
                  type="button"
                  aria-label={`More actions for ${title}`}
                  data-slot="blog-mobile-card-more"
                  onClick={(event) => {
                    sheetOpener.current = event.currentTarget;
                    setSheetFor(item.id);
                  }}
                  className="relative z-10 flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground outline-none after:absolute after:-inset-0.5 hover:bg-surface-subtle focus-visible:ring-focus"
                >
                  <Icon name="more-horizontal" size={22} />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {items.length > 0 && remaining > 0 ? (
        <button
          type="button"
          data-slot="blog-mobile-load-more"
          disabled={loading}
          aria-busy={loading || undefined}
          onClick={onLoadMore}
          className="min-h-11 cursor-pointer self-center rounded-md px-space-4 text-label-small text-muted-foreground outline-none hover:text-foreground focus-visible:ring-focus disabled:cursor-wait"
        >
          {`+ ${remaining} older ${remaining === 1 ? "post" : "posts"} · Load more`}
        </button>
      ) : null}

      {empty ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card">{empty}</div>
      ) : null}

      <MobileActionsSheet
        post={sheetItem ? menuPost(sheetItem) : null}
        subtitle={sheetItem ? subtitle(sheetItem) : ""}
        open={sheetFor !== null}
        onOpenChange={(open) => !open && setSheetFor(null)}
        returnFocus={() => sheetOpener.current}
        onReload={onReload}
        onDone={(action) => {
          setSheetFor(null);
          onDone(action);
        }}
      />
    </div>
  );
}
