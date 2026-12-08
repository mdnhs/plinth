// client: the reply text, quick-reply insertion at the caret and the ⌘/Ctrl+Enter shortcut
"use client";

import { useId, useRef, useState, type KeyboardEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { REPLY_MAX, composerMailto, insertAtCaret } from "../../lib/admin";
import type { InboxMessage } from "../../schemas/messages";

export type ReplyComposerProps = {
  message: InboxMessage;
  quickReplies: readonly string[];
  /** The site contact email ("From …" only when set). */
  from: string | null;
  siteTitle: string;
  /** The text kept for this message while the page is open (memory only, MSG-055). */
  draft: string;
  onDraftChange: (text: string) => void;
};

/**
 * Reply composer (MSG-055, OD-244; Figma `95:2438`): 1px `input`, radius xl. To row (padding 10/16, gap 8, bottom
 * `border`): "To" Caption `muted-foreground`, the address Label/Small, "From <site contact email>" at the right when
 * set; the 120px text area (padding 12/16, Body/Small, "Write your reply…", up to 2000); the footer (`surface-subtle`,
 * top `border`, padding 10/12, gap 8): the Quick reply chips (1px `border`, radius full, padding 4/8, Caption; hidden
 * when none; a click inserts at the caret) and one Primary "Open in mail app" (arrow-up-right 16) opening
 * `replyMailto` with the text. There is no "Send reply": nothing is emailed (OD-245). ⌘/Ctrl+Enter does the same.
 */
export function ReplyComposer({
  message,
  quickReplies,
  from,
  siteTitle,
  draft,
  onDraftChange,
}: ReplyComposerProps) {
  const id = useId();
  const area = useRef<HTMLTextAreaElement>(null);
  const link = useRef<HTMLAnchorElement>(null);
  const [text, setText] = useState(draft);
  const update = (next: string) => {
    setText(next);
    onDraftChange(next);
  };

  const insert = (reply: string) => {
    const el = area.current;
    const start = el?.selectionStart ?? text.length;
    const end = el?.selectionEnd ?? text.length;
    const next = insertAtCaret(text, reply, start, end);
    const value = next.value.slice(0, REPLY_MAX);
    update(value);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const caret = Math.min(next.caret, value.length);
      el.setSelectionRange(caret, caret);
    });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || !(event.metaKey || event.ctrlKey)) return;
    event.preventDefault();
    link.current?.click();
  };

  return (
    <div className="flex w-full flex-col gap-space-5">
      <div
        data-slot="reply-composer"
        className="flex w-full flex-col overflow-hidden rounded-xl border border-input bg-background"
      >
        <div
          data-slot="reply-composer-to"
          className="flex items-center gap-space-2 border-b border-border px-space-4 py-space-2-5"
        >
          <span className="shrink-0 text-caption leading-4 text-muted-foreground">To</span>
          <span className="min-w-px truncate text-label-small leading-[18px] text-foreground">
            {message.email}
          </span>
          <span className="h-px min-w-px flex-1" />
          {from ? (
            <span className="min-w-px truncate text-caption leading-4 text-muted-foreground">
              {`From ${from}`}
            </span>
          ) : null}
        </div>
        <label htmlFor={`${id}-reply`} className="sr-only">
          {`Reply to ${message.name}`}
        </label>
        <textarea
          ref={area}
          id={`${id}-reply`}
          data-slot="reply-composer-text"
          value={text}
          maxLength={REPLY_MAX}
          placeholder="Write your reply…"
          aria-describedby={`${id}-hint`}
          onChange={(event) => update(event.target.value)}
          onKeyDown={onKeyDown}
          className="h-[120px] w-full resize-none bg-transparent px-space-4 py-space-3 text-body-small text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-focus focus-visible:ring-inset"
        />
        <div
          data-slot="reply-composer-footer"
          className="flex items-center gap-space-2 border-t border-border bg-surface-subtle px-space-3 py-space-2-5"
        >
          <div
            data-slot="reply-composer-templates"
            className="flex min-w-px flex-1 flex-wrap items-center gap-space-1-5"
          >
            {quickReplies.map((reply, index) => (
              <button
                key={`${index}-${reply}`}
                type="button"
                data-slot="quick-reply"
                onClick={() => insert(reply)}
                className="max-w-full cursor-pointer truncate rounded-full border border-border px-space-2 py-space-1 text-caption leading-4 text-foreground outline-none hover:bg-background focus-visible:ring-focus"
              >
                {reply}
              </button>
            ))}
          </div>
          <Button asChild variant="primary" className="shrink-0">
            <a
              ref={link}
              data-slot="reply-open-mail"
              href={composerMailto(message, siteTitle, text)}
            >
              Open in mail app
              <Icon name="arrow-up-right-01" size={16} />
            </a>
          </Button>
        </div>
      </div>
      <p
        id={`${id}-hint`}
        data-slot="reply-composer-hint"
        className="flex items-center gap-space-1-5 text-caption leading-4 text-muted-foreground"
      >
        <Icon name="alert-circle" size={14} className="shrink-0" />
        Replies open in your mail app. Mark the message done when you have answered.
      </p>
    </div>
  );
}
