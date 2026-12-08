// client: arrow-key movement between rows and the load-more observer of the inbox list
"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import { Button } from "@/shared/ui/button";
import { emptyTabText, noMatchText } from "../../lib/admin";
import type { InboxMessageSummary, InboxStatus } from "../../schemas/messages";
import { MessageRow } from "./message-row";
import type { InboxClock } from "./use-inbox-clock";

export type MessageListProps = {
  items: InboxMessageSummary[];
  selectedId: string | null;
  tab: InboxStatus;
  q: string;
  clock: InboxClock | null;
  hasMore: boolean;
  loadingMore: boolean;
  onSelect: (id: string) => void;
  onLoadMore: () => void;
  onClearSearch: () => void;
};

/**
 * The list pane (MSG-051, Figma `95:2345`: 380 wide, right `border`): a labelled region "Messages" (MSG-096) holding
 * a plain list of row buttons; ↑/↓ move between rows, Enter opens. The next page loads when the list end scrolls
 * into view, and with the "Load more" button (keyboard and reduced motion). With no row: "No messages match “q”."
 * with "Clear search" while searching (MSG-057), else "Nothing in New." / "Nothing in Done." (MSG-058).
 */
export function MessageList({
  items,
  selectedId,
  tab,
  q,
  clock,
  hasMore,
  loadingMore,
  onSelect,
  onLoadMore,
  onClearSearch,
}: MessageListProps) {
  const listRef = useRef<HTMLUListElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  const loadMore = useRef(onLoadMore);
  useEffect(() => {
    loadMore.current = onLoadMore;
  }, [onLoadMore]);

  useEffect(() => {
    const end = endRef.current;
    if (!end || !hasMore || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) loadMore.current();
    });
    observer.observe(end);
    return () => observer.disconnect();
  }, [hasMore, items.length]);

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const rows = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('[data-slot="message-row"]') ?? [],
    );
    const index = rows.indexOf(event.currentTarget);
    const next = rows[index + (event.key === "ArrowDown" ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    next.focus();
  };

  return (
    <section
      aria-label="Messages"
      data-slot="message-list"
      className="flex h-full w-[380px] shrink-0 flex-col overflow-y-auto border-r border-border"
    >
      {items.length > 0 ? (
        <ul ref={listRef} className="flex flex-col">
          {items.map((item) => (
            <MessageRow
              key={item.id}
              item={item}
              selected={item.id === selectedId}
              onSelect={onSelect}
              clock={clock}
              onKeyDown={onKeyDown}
            />
          ))}
        </ul>
      ) : (
        <div
          data-slot="message-list-empty"
          className="flex flex-col items-center gap-space-2 px-space-6 py-space-10 text-center"
        >
          <p className="text-body-small text-muted-foreground">
            {q ? noMatchText(q) : emptyTabText(tab)}
          </p>
          {q ? (
            <button
              type="button"
              onClick={onClearSearch}
              className="cursor-pointer rounded-xs text-label-small text-foreground underline underline-offset-2 outline-none focus-visible:ring-focus"
            >
              Clear search
            </button>
          ) : null}
        </div>
      )}
      {hasMore ? (
        <div ref={endRef} data-slot="message-list-more" className="flex justify-center p-space-4">
          <Button variant="outline" disabled={loadingMore} onClick={onLoadMore}>
            {loadingMore ? "Loading…" : "Load more"}
          </Button>
        </div>
      ) : null}
    </section>
  );
}
