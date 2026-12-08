// client: the mobile list's search field, segmented filter and swipe-to-done rows
"use client";

import { Avatar } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { EmptyState } from "@/shared/ui/empty-state";
import { Icon } from "@/shared/ui/icon/icon";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { EMPTY_INBOX, emptyTabText, noMatchText, rowHiddenText, tabName } from "../../lib/admin";
import { inboxTime, senderInitials, senderTint } from "../../lib/format";
import {
  inboxStatuses,
  type InboxCounts,
  type InboxMessageSummary,
  type InboxStatus,
} from "../../schemas/messages";
import type { InboxClock } from "./use-inbox-clock";
import { useSwipeDone } from "./use-swipe-done";

export type MobileMessagesProps = {
  items: InboxMessageSummary[];
  counts: InboxCounts;
  tab: InboxStatus;
  q: string;
  search: string;
  clock: InboxClock | null;
  writable: boolean;
  hasMore: boolean;
  loadingMore: boolean;
  /** No message at all: the empty state in the mobile card look (MSG-067). */
  empty: boolean;
  onSearch: (value: string) => void;
  onTab: (tab: InboxStatus) => void;
  onSelect: (id: string) => void;
  /** Resolves false when the write failed (the swiped row snaps back). */
  onDone: (item: InboxMessageSummary) => Promise<boolean>;
  onLoadMore: () => void;
  onClearSearch: () => void;
  onCopyLink: () => void;
};

/**
 * One mobile row (`109:5222`): padding 14, gap 12, Avatar 44 (the 40 text style), the Top line as the desktop row, the
 * body's first line wrapping to two lines (`109:5241`), the Tag. Swipe left past 30% marks it done (New rows only);
 * the row is a link-like button read as "<Name>, <unread|read>, <time>: <first line>".
 */
function MobileRow({
  item,
  clock,
  writable,
  onSelect,
  onDone,
}: {
  item: InboxMessageSummary;
  clock: InboxClock | null;
  writable: boolean;
  onSelect: (id: string) => void;
  /** Resolves false when the write failed (the swiped row snaps back). */
  onDone: (item: InboxMessageSummary) => Promise<boolean>;
}) {
  const time = clock ? inboxTime(new Date(item.createdAt), clock.now, clock.timeZone) : "";
  const hidden = rowHiddenText(item);
  const tone = item.unread ? "text-foreground" : "text-muted-foreground";
  const swipe = useSwipeDone({
    onDone: () => onDone(item),
    disabled: !writable || item.status === "done",
    resetKey: `${item.status}:${item.version}`,
  });
  return (
    <li
      data-slot="mobile-message-item"
      className="relative overflow-hidden border-b border-border last:border-b-0"
    >
      {/* What the swipe reveals: the Done action. */}
      <span
        aria-hidden="true"
        className="absolute inset-0 flex items-center justify-end gap-space-1-5 bg-brand-subtle pr-space-5 text-label-small text-brand-foreground"
      >
        <Icon name="checkmark-circle-02" size={18} />
        Done
      </span>
      <button
        type="button"
        data-slot="mobile-message-row"
        data-id={item.id}
        data-state={item.unread ? "unread" : "read"}
        onClick={() => onSelect(item.id)}
        {...swipe.handlers}
        style={{ transform: swipe.offset ? `translateX(${swipe.offset}px)` : undefined }}
        className={`relative flex w-full min-w-px cursor-pointer touch-pan-y items-start gap-space-3 bg-card p-space-3-5 text-left outline-none select-none focus-visible:ring-focus focus-visible:ring-inset ${
          swipe.dragging ? "" : "transition-transform duration-200 motion-reduce:transition-none"
        }`}
      >
        <span aria-hidden="true" className="flex shrink-0">
          <Avatar
            name={item.name}
            initials={senderInitials(item.name)}
            tint={senderTint(item.id)}
            size={44}
          />
        </span>
        <span className="flex min-w-px flex-1 flex-col gap-space-1">
          <span data-slot="mobile-message-top" className="flex w-full items-center gap-space-2">
            <bdi
              data-slot="mobile-message-name"
              className={`min-w-px flex-1 truncate ${
                item.unread
                  ? "text-label-strong leading-[19px] text-foreground"
                  : "text-label-small leading-[18px] text-muted-foreground"
              }`}
            >
              {item.name}
            </bdi>
            <span className="sr-only">{hidden.afterName}</span>
            <span className={`shrink-0 text-caption leading-4 whitespace-nowrap ${tone}`}>
              {time}
            </span>
            <span className="sr-only">{hidden.afterTime}</span>
            {item.unread ? (
              <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brand" />
            ) : null}
          </span>
          <span
            data-slot="mobile-message-line"
            className={`line-clamp-2 w-full text-body-small [overflow-wrap:anywhere] ${tone}`}
          >
            {item.firstLine}
          </span>
          {item.topic ? (
            <span className="flex">
              <span
                data-slot="mobile-message-tag"
                className="rounded-xs border border-border px-space-1-5 py-space-0-5 text-caption leading-4 whitespace-nowrap text-muted-foreground"
              >
                {item.topic}
              </span>
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}

/**
 * The mobile inbox list (MSG-065, Figma content `109:5175`: padding 16/16/24, gap 16): the 44px Search card "Search
 * messages", the Segmented Control "New · N" / "Done · N" / "All · N" (the same URL state as the desktop tabs), the
 * card list and the hint. With no message at all, the shared Empty State in the card look (MSG-067).
 */
export function MobileMessages({
  items,
  counts,
  tab,
  q,
  search,
  clock,
  writable,
  hasMore,
  loadingMore,
  empty,
  onSearch,
  onTab,
  onSelect,
  onDone,
  onLoadMore,
  onClearSearch,
  onCopyLink,
}: MobileMessagesProps) {
  return (
    <div data-slot="mobile-messages" className="flex flex-col gap-space-4 lg:hidden">
      <label
        data-slot="mobile-messages-search"
        className="flex items-center gap-space-2 rounded-xl border border-border bg-card px-space-3 py-space-2-5 has-[:focus-visible]:ring-focus"
      >
        <Icon name="search-01" size={18} className="shrink-0 text-foreground" />
        <input
          type="search"
          value={search}
          placeholder="Search messages"
          aria-label="Search messages"
          onChange={(event) => onSearch(event.target.value)}
          className="h-[22px] min-w-px flex-1 bg-transparent text-body-small text-foreground outline-none placeholder:text-muted-foreground [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <SegmentedControl
        label="Message status"
        value={tab}
        onValueChange={(value) => onTab(value as InboxStatus)}
        options={inboxStatuses.map((status) => ({
          value: status,
          label: `${tabName(status)} · ${counts[status]}`,
        }))}
      />
      {empty ? (
        <div data-slot="mobile-messages-empty" className="rounded-xl border border-border bg-card">
          <EmptyState
            icon="inbox"
            title={EMPTY_INBOX.title}
            description={EMPTY_INBOX.description}
            action={
              <Button variant="outline" leadingIcon="copy-01" onClick={onCopyLink}>
                {EMPTY_INBOX.action}
              </Button>
            }
          />
        </div>
      ) : (
        <section
          aria-label="Messages"
          data-slot="mobile-message-list"
          // The focus lands here after the open message left the list and no row follows it (MSG-096).
          tabIndex={-1}
          className="overflow-hidden rounded-xl border border-border bg-card outline-none focus-visible:ring-focus"
        >
          {items.length > 0 ? (
            <ul className="flex flex-col">
              {items.map((item) => (
                <MobileRow
                  key={item.id}
                  item={item}
                  clock={clock}
                  writable={writable}
                  onSelect={onSelect}
                  onDone={onDone}
                />
              ))}
            </ul>
          ) : (
            <div className="flex flex-col items-center gap-space-2 px-space-4 py-space-8 text-center">
              <p className="text-body-small text-muted-foreground">
                {q ? noMatchText(q) : emptyTabText(tab)}
              </p>
              {q ? (
                <button
                  type="button"
                  onClick={onClearSearch}
                  className="min-h-11 cursor-pointer rounded-xs px-space-2 text-label-small text-foreground underline underline-offset-2 outline-none focus-visible:ring-focus"
                >
                  Clear search
                </button>
              ) : null}
            </div>
          )}
          {hasMore ? (
            <div className="flex justify-center border-t border-border p-space-3">
              <Button variant="outline" disabled={loadingMore} onClick={onLoadMore}>
                {loadingMore ? "Loading…" : "Load more"}
              </Button>
            </div>
          ) : null}
        </section>
      )}
      {empty ? null : (
        <p
          data-slot="mobile-messages-hint"
          className="flex items-center gap-space-1-5 px-space-1 text-caption leading-4 text-muted-foreground"
        >
          <Icon name="alert-circle" size={14} className="shrink-0" />
          Swipe left on a message to mark it done.
        </p>
      )}
    </div>
  );
}
