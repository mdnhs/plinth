import { cache } from "react";
import {
  registerOverviewSource,
  type OverviewActivityItem,
  type OverviewAttentionItem,
  type OverviewSource,
} from "@/features/admin-shell";
import { relativeTime } from "@/shared/lib/relative-time";
import { firstLine, unreadLabel } from "../lib/format";
import type { InboxMessageSummary } from "../schemas/messages";
import { readNewestUnread, readRecentMessages, readUnreadCount } from "./inbox";

export type MessagesOverviewDeps = {
  /** Unread, undeleted messages (default: the uncached count; the Overview is dynamic). */
  readUnreadCount?: () => Promise<number>;
  /** The newest unread, undeleted message, or null. */
  readNewestUnread?: () => Promise<InboxMessageSummary | null>;
  /** The newest undeleted messages, newest first. */
  readRecent?: (n: number) => Promise<InboxMessageSummary[]>;
  /** The request time for relative dates. */
  now?: () => Date;
};

/** Activity rows this slice contributes (MSG-085). */
const ACTIVITY_LIMIT = 5;
/** The attention row's preview of the newest unread message, in code points (MSG-085). */
const PREVIEW_MAX = 60;

/**
 * The messages' Overview contribution (MSG-085, OD-256): the unread count (no published items or drafts), one brand
 * attention row while anything is unread ("N unread messages" / "<name> · <first line>" / "Reply" (with the shell's arrow) to that message, first in the card)
 * and "<Name> sent a message via Let’s Talk" for the five newest messages. No checklist item. Every read skips
 * deleted messages, so a delete leaves all three at once. One read of each kind per Overview request.
 */
export function messagesOverviewSource(deps: MessagesOverviewDeps = {}): OverviewSource {
  const unread = cache(deps.readUnreadCount ?? (() => readUnreadCount()));
  const newest = cache(deps.readNewestUnread ?? (() => readNewestUnread()));
  const recent = cache(deps.readRecent ?? ((n: number) => readRecentMessages(n)));
  const now = deps.now ?? (() => new Date());

  return {
    id: "messages",
    stats: async () => ({ unreadMessages: await unread() }),
    attention: async () => {
      const [count, message] = await Promise.all([unread(), newest()]);
      if (count === 0 || !message) return [];
      const item: OverviewAttentionItem = {
        id: "messages-unread",
        title: unreadLabel(count),
        // The shell draws "<name> · <first line>" with the name in <bdi> (MSG-090).
        detailName: message.name,
        detail: firstLine(message.firstLine, PREVIEW_MAX),
        // The shell draws the arrow after the label (90:1188 "Reply →").
        actionLabel: "Reply",
        href: `/admin/messages?id=${message.id}`,
        icon: "inbox",
        tone: "brand",
        // Drawn first in the attention card (90:1188).
        priority: 10,
      };
      return [item];
    },
    activity: async () => {
      const clock = now();
      return (await recent(ACTIVITY_LIMIT)).map((message): OverviewActivityItem => ({
        id: `messages-received-${message.id}`,
        actor: message.name,
        verb: "sent a message via",
        subject: "Let’s Talk",
        relativeTime: relativeTime(new Date(message.createdAt), clock),
        icon: "inbox",
      }));
    },
  };
}

/** Registers the messages Overview source (MSG-085); called by `registerMessagesHooks`. */
export function registerMessagesOverview(deps: MessagesOverviewDeps = {}): void {
  registerOverviewSource(messagesOverviewSource(deps));
}
