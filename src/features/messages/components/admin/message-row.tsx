import type { KeyboardEvent, Ref } from "react";
import { Avatar } from "@/shared/ui/avatar";
import { inboxTime, senderInitials, senderTint } from "../../lib/format";
import { rowHiddenText } from "../../lib/admin";
import type { InboxMessageSummary } from "../../schemas/messages";
import type { InboxClock } from "./use-inbox-clock";

export type MessageRowProps = {
  item: InboxMessageSummary;
  selected: boolean;
  onSelect: (id: string) => void;
  clock: InboxClock | null;
  onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
  ref?: Ref<HTMLButtonElement>;
};

/**
 * One inbox row (MSG-051, Figma `95:2346` unread / `95:2369` read): padding 14/16, gap 12, bottom `border`; Avatar 36
 * (the sender's initials and tint, MSG-009); the Top line (gap 8): the name (unread Label/Strong `foreground`, read
 * 13 Medium `muted-foreground`), the time (Caption) and the 8px `brand` unread dot; the first line (Body/Small, one
 * line with an ellipsis; `muted-foreground` when read); the topic Tag (1px `border`, radius xs, padding 2/6, Caption
 * `muted-foreground`) only when set (OD-242). The selected row is `brand-subtle` with a 3px `brand` bar. The row is a
 * button read from its own text as "<Name>, <unread|read>, <time>: <first line>" (and the topic): hidden words, not an
 * aria-label, so the visible text stays part of the name.
 */
export function MessageRow({ item, selected, onSelect, clock, onKeyDown, ref }: MessageRowProps) {
  const time = clock ? inboxTime(new Date(item.createdAt), clock.now, clock.timeZone) : "";
  const tone = item.unread ? "text-foreground" : "text-muted-foreground";
  const hidden = rowHiddenText(item);
  return (
    <li data-slot="message-row-item" className="flex">
      <button
        ref={ref}
        type="button"
        data-slot="message-row"
        data-id={item.id}
        data-state={item.unread ? "unread" : "read"}
        aria-current={selected ? "true" : undefined}
        onClick={() => onSelect(item.id)}
        onKeyDown={onKeyDown}
        className={`relative flex w-full min-w-px cursor-pointer items-start gap-space-3 border-b border-border px-space-4 py-space-3-5 text-left outline-none focus-visible:z-10 focus-visible:ring-focus ${
          selected ? "bg-brand-subtle" : "bg-transparent hover:bg-surface-subtle"
        }`}
      >
        {selected ? (
          <span
            aria-hidden="true"
            data-slot="message-row-bar"
            className="absolute inset-y-0 left-0 w-[3px] bg-brand"
          />
        ) : null}
        <span aria-hidden="true" className="flex shrink-0">
          <Avatar
            name={item.name}
            initials={senderInitials(item.name)}
            tint={senderTint(item.id)}
            size={36}
            initialsStyle="badge"
          />
        </span>
        <span data-slot="message-row-stack" className="flex min-w-px flex-1 flex-col gap-space-1">
          <span data-slot="message-row-top" className="flex w-full items-center gap-space-2">
            <bdi
              data-slot="message-row-name"
              className={`min-w-px flex-1 truncate ${
                item.unread
                  ? "text-label-strong leading-[19px] text-foreground"
                  : "text-label-small leading-[18px] text-muted-foreground"
              }`}
            >
              {item.name}
            </bdi>
            <span className="sr-only">{hidden.afterName}</span>
            <span
              data-slot="message-row-time"
              className={`shrink-0 text-caption leading-4 whitespace-nowrap ${tone}`}
            >
              {time}
            </span>
            <span className="sr-only">{hidden.afterTime}</span>
            {item.unread ? (
              <span
                aria-hidden="true"
                data-slot="message-row-dot"
                className="size-2 shrink-0 rounded-full bg-brand"
              />
            ) : null}
          </span>
          <span
            data-slot="message-row-line"
            className={`block w-full truncate text-body-small ${tone}`}
          >
            {item.firstLine}
          </span>
          {item.topic ? (
            <span data-slot="message-row-tag" className="flex">
              <span className="rounded-xs border border-border px-space-1-5 py-space-0-5 text-caption leading-4 whitespace-nowrap text-muted-foreground">
                {item.topic}
              </span>
            </span>
          ) : null}
        </span>
      </button>
    </li>
  );
}
