import { useId, type ReactNode, type Ref } from "react";
import { Avatar } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { IconButton } from "@/shared/ui/icon-button";
import { StatusBadge } from "@/shared/ui/status-badge";
import { receivedLabel, senderInitials, senderTint, viaLabel } from "../../lib/format";
import type { InboxMessage, MessagePatch } from "../../schemas/messages";
import { TopicSelect } from "./topic-select";
import type { InboxClock } from "./use-inbox-clock";

export type MessageDetailProps = {
  message: InboxMessage;
  topics: readonly string[];
  clock: InboxClock | null;
  /** False while offline or while a write runs: every write control is disabled. */
  writable: boolean;
  onPatch: (patch: MessagePatch) => void;
  onDelete: () => void;
  onCopyEmail: () => void;
  deleteRef?: Ref<HTMLButtonElement>;
  /** The reply composer (MSG-055). */
  composer: ReactNode;
};

/** One meta column (`95:2423`): the key in Label/Group (11, upper case, `foreground-secondary`) over the value. */
function Meta({ id, label, children }: { id?: string; label: string; children: ReactNode }) {
  return (
    <div data-slot="message-meta-item" className="flex shrink-0 flex-col gap-space-0-5">
      <span
        id={id}
        className="text-label-group leading-4 whitespace-nowrap text-foreground-secondary uppercase"
      >
        {label}
      </span>
      <span className="text-label-small leading-[18px] whitespace-nowrap text-foreground">
        {children}
      </span>
    </div>
  );
}

/**
 * The detail pane (MSG-052, Figma `95:2389`): a labelled region named by the sender (MSG-096). Header `95:2390`
 * (padding 18/16/18/24, gap 14, bottom `border`): Avatar 44, the name (Heading/H3 in `<bdi>`) with the "New" badge
 * while `status = new`, the email with "Copy email address"; Outline "Mark as done" (checkmark-circle-02) or "Move
 * to New"; Icon button "Delete message" 44. Body `95:2421` (padding 20/24, gap 20): Meta `95:2422` (gap 32: Received,
 * Via, Topic; no "Completed", OD-249), the Message card `95:2435` (`muted`, radius xl, padding 16/20/18, gap 8: "WHAT
 * THEY WANT TO TALK ABOUT" and the body as plain text in Heading/H4, `pre-wrap`, never HTML), then the composer.
 */
export function MessageDetail({
  message,
  topics,
  clock,
  writable,
  onPatch,
  onDelete,
  onCopyEmail,
  deleteRef,
  composer,
}: MessageDetailProps) {
  const topicId = useId();
  const done = message.status === "done";
  return (
    <section
      aria-label={message.name}
      data-slot="message-detail"
      data-id={message.id}
      className="flex h-full min-w-px flex-1 flex-col"
    >
      <div
        data-slot="message-detail-header"
        className="flex shrink-0 items-center gap-space-3-5 border-b border-border py-[18px] pr-space-4 pl-space-6"
      >
        <span aria-hidden="true" className="flex shrink-0">
          <Avatar
            name={message.name}
            initials={senderInitials(message.name)}
            tint={senderTint(message.id)}
            size={44}
          />
        </span>
        <div data-slot="message-detail-who" className="flex min-w-px flex-1 flex-col gap-space-0-5">
          <div className="flex min-w-px items-center gap-space-2">
            <h2
              data-slot="message-detail-name"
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
          <div
            data-slot="message-detail-email"
            className="flex min-w-px items-center gap-space-1-5"
          >
            <span className="min-w-px truncate text-body-small text-muted-foreground">
              {message.email}
            </span>
            <button
              type="button"
              aria-label="Copy email address"
              data-slot="message-copy-email"
              onClick={onCopyEmail}
              className="relative inline-flex size-3.5 shrink-0 cursor-pointer items-center justify-center rounded-xs text-foreground outline-none after:absolute after:-inset-[15px] after:content-[''] focus-visible:ring-focus"
            >
              <Icon name="copy-01" size={14} />
            </button>
          </div>
        </div>
        <Button
          variant="outline"
          data-slot="message-status-action"
          // Figma "Mark as done" 139 wide (95:2404); Chrome sets the label a little narrower.
          className="min-w-[139px]"
          leadingIcon={done ? "inbox" : "checkmark-circle-02"}
          disabled={!writable}
          onClick={() => onPatch({ status: done ? "new" : "done" })}
        >
          {done ? "Move to New" : "Mark as done"}
        </Button>
        <IconButton
          ref={deleteRef}
          icon="delete-02"
          label="Delete message"
          size="lg"
          data-slot="message-delete"
          disabled={!writable}
          onClick={onDelete}
        />
      </div>
      <div
        data-slot="message-detail-body"
        className="flex min-h-px flex-1 flex-col gap-space-5 overflow-y-auto px-space-6 py-space-5"
      >
        <div data-slot="message-meta" className="flex flex-wrap items-start gap-space-8">
          <Meta label="Received">
            {clock ? receivedLabel(new Date(message.createdAt), clock.now, clock.timeZone) : ""}
          </Meta>
          <Meta label="Via">{viaLabel(message.source)}</Meta>
          <Meta id={topicId} label="Topic">
            <TopicSelect
              labelledBy={topicId}
              value={message.topic}
              topics={topics}
              disabled={!writable}
              onChange={(topic) => onPatch({ topic })}
            />
          </Meta>
        </div>
        <div
          data-slot="message-card"
          className="flex w-full shrink-0 flex-col gap-space-2 rounded-xl bg-muted px-space-5 pt-space-4 pb-[18px]"
        >
          <span className="text-label-group leading-4 text-foreground-secondary uppercase">
            What they want to talk about
          </span>
          <p
            data-slot="message-body"
            className="text-heading-h4 leading-[19px] [overflow-wrap:anywhere] whitespace-pre-wrap text-foreground"
          >
            {message.body}
          </p>
        </div>
        {composer}
      </div>
    </section>
  );
}
