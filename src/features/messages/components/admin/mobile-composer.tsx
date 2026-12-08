// client: the mobile reply text, quick replies and the field that grows with its text
"use client";

import { useId, useRef, useState } from "react";
import { useKeyboardInset } from "@/shared/lib/use-keyboard-inset";
import { Icon } from "@/shared/ui/icon/icon";
import { REPLY_MAX, composerMailto, insertAtCaret } from "../../lib/admin";
import type { InboxMessage } from "../../schemas/messages";

export type MobileComposerProps = {
  message: InboxMessage;
  quickReplies: readonly string[];
  siteTitle: string;
  draft: string;
  onDraftChange: (text: string) => void;
};

/**
 * The mobile Composer (MSG-066, Figma `109:5250`): docked to the bottom (`background`, top `border`, padding
 * 10/12/30, gap 10): the Quick replies (pills 38 high, 1px `border`, padding 10/12, Caption; hidden when none), the
 * Input row (gap 8): the Field (`muted`, radius 2xl, padding 12/16, Body/Small, "Reply to <Name>…") and the round 44
 * Send (`primary`, the 20px sent icon). Send is drawn as a send action; nothing is emailed (OD-245), so it opens the
 * reply in the mail app (`replyMailto`, OD-250) and is named "Open reply in mail app". Docked with `position: fixed`
 * and lifted by `useKeyboardInset`, it stays above an on-screen keyboard that resizes or overlays the page (MSG-066).
 */
export function MobileComposer({
  message,
  quickReplies,
  siteTitle,
  draft,
  onDraftChange,
}: MobileComposerProps) {
  const id = useId();
  const field = useRef<HTMLTextAreaElement>(null);
  const docked = useRef<HTMLDivElement>(null);
  // An overlaying keyboard (iOS Safari, Chrome Android) shrinks only the visual viewport: the composer follows it.
  useKeyboardInset(docked);
  const [text, setText] = useState(draft);
  const update = (next: string) => {
    setText(next);
    onDraftChange(next);
  };
  const insert = (reply: string) => {
    const el = field.current;
    const next = insertAtCaret(
      text,
      reply,
      el?.selectionStart ?? text.length,
      el?.selectionEnd ?? text.length,
    );
    update(next.value.slice(0, REPLY_MAX));
  };
  return (
    <div
      ref={docked}
      data-slot="mobile-composer"
      // Above the keyboard (`--keyboard-inset`); the drawn 30px bottom padding, or the home-indicator inset when it is
      // larger (and none of it while the keyboard is open, it covers that area).
      className="fixed inset-x-0 bottom-[var(--keyboard-inset,0px)] z-30 flex flex-col gap-space-2-5 border-t border-border bg-background px-space-3 pt-space-2-5 pb-[max(30px,env(safe-area-inset-bottom))] data-[keyboard=open]:pb-space-2-5 lg:hidden"
    >
      {quickReplies.length > 0 ? (
        <div
          data-slot="mobile-quick-replies"
          className="-my-[4px] flex gap-space-1-5 overflow-x-auto overflow-y-hidden py-[4px] [scrollbar-width:none]"
        >
          {quickReplies.map((reply, index) => (
            <button
              key={`${index}-${reply}`}
              type="button"
              data-slot="mobile-quick-reply"
              onClick={() => insert(reply)}
              className="relative shrink-0 cursor-pointer rounded-full border border-border px-space-3 py-space-2-5 text-caption leading-4 whitespace-nowrap text-foreground outline-none after:absolute after:-inset-y-[4px] after:inset-x-0 focus-visible:ring-focus"
            >
              {reply}
            </button>
          ))}
        </div>
      ) : null}
      <div data-slot="mobile-composer-row" className="flex items-center gap-space-2">
        <label htmlFor={`${id}-reply`} className="sr-only">
          {`Reply to ${message.name}`}
        </label>
        <textarea
          ref={field}
          id={`${id}-reply`}
          data-slot="mobile-composer-field"
          rows={1}
          value={text}
          maxLength={REPLY_MAX}
          placeholder={`Reply to ${message.name}…`}
          onChange={(event) => update(event.target.value)}
          className="field-sizing-content max-h-[132px] min-h-[46px] min-w-px flex-1 resize-none rounded-2xl bg-muted px-space-4 py-space-3 text-body-small text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-focus"
        />
        <a
          data-slot="mobile-composer-send"
          href={composerMailto(message, siteTitle, text)}
          aria-label="Open reply in mail app"
          className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground outline-none hover:bg-primary-hover focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced"
        >
          <Icon name="sent" size={20} />
        </a>
      </div>
    </div>
  );
}
