// client: the mobile detail's topic picker sheet and its actions
"use client";

import { useState, type ReactNode } from "react";
import { Avatar } from "@/shared/ui/avatar";
import { BottomSheet, BottomSheetItem } from "@/shared/ui/bottom-sheet";
import { Icon } from "@/shared/ui/icon/icon";
import { Sheet } from "@/shared/ui/sheet";
import { StatusBadge } from "@/shared/ui/status-badge";
import { composerMailto, topicOptions } from "../../lib/admin";
import { receivedLabel, senderInitials, senderTint, viaLabel } from "../../lib/format";
import type { InboxMessage, MessagePatch } from "../../schemas/messages";
import type { InboxClock } from "./use-inbox-clock";

export type MobileMessageDetailProps = {
  message: InboxMessage;
  topics: readonly string[];
  clock: InboxClock | null;
  writable: boolean;
  siteTitle: string;
  /** The composer text, for "Open in mail". */
  draft: string;
  onPatch: (patch: MessagePatch) => void;
  onCopyEmail: () => void;
  /** The docked composer (MSG-066). */
  composer: ReactNode;
};

const CHIP =
  "inline-flex items-center rounded-full border border-border bg-card px-space-2-5 py-space-1 text-caption leading-4 whitespace-nowrap text-foreground";
const ACTION =
  "relative flex min-w-px flex-1 cursor-pointer items-center justify-center gap-space-2 rounded-xl border border-border bg-card py-space-3 text-label-small leading-[18px] text-foreground outline-none focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50";

/**
 * The mobile detail (MSG-066, Figma `109:5263` content `109:5277`: padding 16/16/24, gap 16): a region named by the
 * sender. Sender (Avatar 52, the name in Heading/H3 `<bdi>` with the New badge, the email with "Copy email address"),
 * the Meta chips (received, via, and the topic chip that opens the topic picker sheet), the Message card (`card`, 1px
 * `border`, radius xl, padding 14/16/16, gap 6), the two actions "Mark as done" (or "Move to New") and "Open in mail"
 * (44 high), then the docked composer. The Detail app bar (Back, Delete) is set by the inbox.
 */
export function MobileMessageDetail({
  message,
  topics,
  clock,
  writable,
  siteTitle,
  draft,
  onPatch,
  onCopyEmail,
  composer,
}: MobileMessageDetailProps) {
  const [picking, setPicking] = useState(false);
  const done = message.status === "done";
  return (
    <section
      aria-label={message.name}
      data-slot="mobile-message-detail"
      data-id={message.id}
      // The docked composer (135 high and more while the field grows) never covers the last action.
      className="flex flex-col gap-space-4 pb-[160px] lg:hidden"
    >
      <div data-slot="mobile-message-sender" className="flex items-center gap-space-3">
        <span aria-hidden="true" className="flex shrink-0">
          <Avatar
            name={message.name}
            initials={senderInitials(message.name)}
            tint={senderTint(message.id)}
            size={52}
          />
        </span>
        <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
          <div className="flex min-w-px items-center gap-space-2">
            <h2
              data-slot="mobile-message-name"
              className="min-w-px truncate text-heading-h3 leading-6 text-foreground"
            >
              <bdi>{message.name}</bdi>
            </h2>
            {done ? null : (
              <span className="flex shrink-0">
                <StatusBadge status="new" />
              </span>
            )}
          </div>
          <div className="flex min-w-px items-center gap-space-1-5">
            <span
              data-slot="mobile-message-email"
              className="min-w-px truncate text-body-small text-muted-foreground"
            >
              {message.email}
            </span>
            <button
              type="button"
              aria-label="Copy email address"
              onClick={onCopyEmail}
              className="relative inline-flex size-3.5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-foreground outline-none after:absolute after:-inset-[15px] focus-visible:ring-focus"
            >
              <Icon name="copy-01" size={14} />
            </button>
          </div>
        </div>
      </div>
      <div data-slot="mobile-message-meta" className="flex flex-wrap items-start gap-space-2">
        <span className={CHIP}>
          {clock ? receivedLabel(new Date(message.createdAt), clock.now, clock.timeZone) : ""}
        </span>
        <span className={CHIP}>{viaLabel(message.source)}</span>
        <button
          type="button"
          data-slot="mobile-message-topic"
          aria-label={`Topic: ${message.topic ?? "No topic"}. Change topic`}
          disabled={!writable}
          onClick={() => setPicking(true)}
          className={`${CHIP} relative cursor-pointer outline-none after:absolute after:-inset-y-[10px] after:-inset-x-[2px] focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50`}
        >
          {message.topic ?? "No topic"}
        </button>
      </div>
      <div
        data-slot="mobile-message-card"
        className="flex w-full flex-col gap-space-1-5 rounded-xl border border-border bg-card px-space-4 pt-space-3-5 pb-space-4"
      >
        <span className="text-label-group leading-4 text-foreground-secondary uppercase">
          What they want to talk about
        </span>
        <p
          data-slot="mobile-message-body"
          className="text-heading-h4 leading-[19px] [overflow-wrap:anywhere] whitespace-pre-wrap text-foreground"
        >
          {message.body}
        </p>
      </div>
      <div data-slot="mobile-message-actions" className="flex items-start gap-space-2">
        <button
          type="button"
          data-slot="mobile-message-status"
          disabled={!writable}
          onClick={() => onPatch({ status: done ? "new" : "done" })}
          className={ACTION}
        >
          <Icon name={done ? "inbox" : "checkmark-circle-02"} size={18} />
          {done ? "Move to New" : "Mark as done"}
        </button>
        <a
          data-slot="mobile-message-mail"
          href={composerMailto(message, siteTitle, draft)}
          className={ACTION}
        >
          <Icon name="mail-01" size={18} />
          Open in mail
        </a>
      </div>
      {composer}
      <Sheet open={picking} onOpenChange={setPicking}>
        <BottomSheet
          title="Topic"
          subtitle={
            <>
              For the message from <bdi>{message.name}</bdi>
            </>
          }
        >
          <div className="flex flex-col gap-space-1 pb-space-4">
            {[null, ...topicOptions(topics, message.topic)].map((topic) => {
              const current = (topic ?? null) === (message.topic ?? null);
              return (
                <BottomSheetItem
                  key={topic ?? "none"}
                  aria-current={current ? "true" : undefined}
                  icon={current ? "tick-02" : undefined}
                  onClick={() => {
                    setPicking(false);
                    if (!current) onPatch({ topic });
                  }}
                >
                  {topic ?? "No topic"}
                </BottomSheetItem>
              );
            })}
          </div>
        </BottomSheet>
      </Sheet>
    </section>
  );
}
