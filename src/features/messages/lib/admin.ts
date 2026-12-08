import { topicKey } from "../schemas/contact-settings";
import {
  MESSAGE_LIMITS,
  inboxStatuses,
  type InboxCounts,
  type InboxMessage,
  type InboxMessageSummary,
  type InboxStatus,
} from "../schemas/messages";
import { replyMailto, replySubject } from "./mailto";

// Admin inbox state (MSG-050..MSG-058): pure helpers shared by the inbox components and their tests.

/** Typing in the search updates `?q=` after this pause (MSG-050). */
export const INBOX_SEARCH_DEBOUNCE_MS = 250;
/** The composer text limit (MSG-055). */
export const REPLY_MAX = 2000;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu;
/** A `?id` that can be a message id (a hand-edited one is never sent to the API, MSG-050). */
export const isMessageId = (value: string) => UUID.test(value);

export type InboxSearch = { tab: InboxStatus; q: string; id: string | null };

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * The inbox URL state (MSG-050) from the page's search params: `?tab=new|done|all` (default New, OD-243), `?q=`
 * (trimmed, at most 100 characters) and `?id=`.
 */
export function readInboxSearch(
  params: Record<string, string | string[] | undefined>,
): InboxSearch {
  const tab = first(params.tab);
  const q = (first(params.q) ?? "").trim().slice(0, MESSAGE_LIMITS.search);
  const id = first(params.id);
  return {
    tab: (inboxStatuses as readonly string[]).includes(tab ?? "") ? (tab as InboxStatus) : "new",
    q,
    id: id ? id : null,
  };
}

const TAB_NAMES: Record<InboxStatus, string> = { new: "New", done: "Done", all: "All" };
export const tabName = (tab: InboxStatus) => TAB_NAMES[tab];

/** The hidden word after a tab's count (MSG-096: the tab reads "New, 2 messages"). */
export const tabCountLabel = (count: number) => (count === 1 ? "message" : "messages");

/**
 * The visually hidden words of a row button (MSG-051): its name is read from its own text as "<Name>, <unread|read>,
 * <time>: <first line>" (and the topic), so the visible text stays part of the name (WCAG 2.5.3).
 */
export function rowHiddenText(item: Pick<InboxMessageSummary, "unread">): {
  afterName: string;
  afterTime: string;
} {
  return { afterName: `, ${item.unread ? "unread" : "read"},`, afterTime: ":" };
}

const belongs = (tab: InboxStatus, status: InboxMessageSummary["status"]) =>
  tab === "all" || tab === status;

/** The counts after a message moved from `before` to `after` (either may be absent: inserted or removed). */
function recount(
  counts: InboxCounts,
  before: Pick<InboxMessageSummary, "status" | "unread"> | null,
  after: Pick<InboxMessageSummary, "status" | "unread"> | null,
): InboxCounts {
  const next = { ...counts };
  const add = (m: Pick<InboxMessageSummary, "status" | "unread"> | null, sign: 1 | -1) => {
    if (!m) return;
    next[m.status] += sign;
    next.all += sign;
    if (m.unread) next.unread += sign;
  };
  add(before, -1);
  add(after, 1);
  return next;
}

/** The row a removal at `index` hands the selection to: the next one, else the one before, else none. */
function neighbour(items: readonly InboxMessageSummary[], index: number): string | null {
  return items[index]?.id ?? items[index - 1]?.id ?? null;
}

/** The summary fields of a full message. */
export function summaryOf(message: InboxMessageSummary): InboxMessageSummary {
  const { id, name, email, firstLine, topic, status, unread, createdAt, version } = message;
  return { id, name, email, firstLine, topic, status, unread, createdAt, version };
}

type ListState = { tab: InboxStatus; items: InboxMessageSummary[]; counts: InboxCounts };

/**
 * A saved message (read, status or topic, MSG-053/MSG-054) applied to the list: the row is updated in place, or it
 * leaves the list when its status no longer belongs to the tab (`next` is then the row to select). `previous` is the
 * message's state before the write when it is not in the list.
 */
export function applyMessage(
  state: ListState,
  message: InboxMessage,
  previous?: Pick<InboxMessageSummary, "status" | "unread">,
): { items: InboxMessageSummary[]; counts: InboxCounts; left: boolean; next: string | null } {
  const index = state.items.findIndex((item) => item.id === message.id);
  const before = index >= 0 ? state.items[index]! : (previous ?? null);
  const counts = before ? recount(state.counts, before, message) : state.counts;
  if (index < 0) return { items: state.items, counts, left: false, next: null };
  if (!belongs(state.tab, message.status)) {
    const items = state.items.filter((item) => item.id !== message.id);
    return { items, counts, left: true, next: neighbour(items, index) };
  }
  const items = state.items.map((item, i) => (i === index ? summaryOf(message) : item));
  return { items, counts, left: false, next: null };
}

/** "Mark all as read" (MSG-053): every listed pair takes its new version; the unread count is 0. */
export function applyAllRead(
  state: Pick<ListState, "items" | "counts">,
  updated: readonly { id: string; version: number }[],
): { items: InboxMessageSummary[]; counts: InboxCounts } {
  const versions = new Map(updated.map((pair) => [pair.id, pair.version]));
  return {
    items: state.items.map((item) =>
      versions.has(item.id) ? { ...item, unread: false, version: versions.get(item.id)! } : item,
    ),
    counts: { ...state.counts, unread: 0 },
  };
}

/** A deleted message leaves the list (MSG-056); `index` is kept for the Undo, `next` is the row to select. */
export function removeRow(
  state: Pick<ListState, "items" | "counts">,
  id: string,
  previous?: Pick<InboxMessageSummary, "status" | "unread">,
): { items: InboxMessageSummary[]; counts: InboxCounts; index: number; next: string | null } {
  const index = state.items.findIndex((item) => item.id === id);
  const before = index >= 0 ? state.items[index]! : (previous ?? null);
  const counts = before ? recount(state.counts, before, null) : state.counts;
  if (index < 0) return { items: state.items, counts, index: -1, next: null };
  const items = state.items.filter((item) => item.id !== id);
  return { items, counts, index, next: neighbour(items, index) };
}

/** An Undo (MSG-056, MSG-007): the restored message is counted again and back at its place when it belongs here. */
export function restoreRow(
  state: ListState,
  message: InboxMessage,
  index: number,
): { items: InboxMessageSummary[]; counts: InboxCounts } {
  const counts = recount(state.counts, null, message);
  if (!belongs(state.tab, message.status) || state.items.some((item) => item.id === message.id))
    return { items: state.items, counts };
  const at = index < 0 ? state.items.length : Math.min(index, state.items.length);
  const items = [...state.items.slice(0, at), summaryOf(message), ...state.items.slice(at)];
  return { items, counts };
}

/** The composer's reply link (MSG-055, MSG-010): only through `replyMailto`. */
export function composerMailto(
  message: Pick<InboxMessage, "email">,
  siteTitle: string,
  text: string,
): string {
  return replyMailto({ to: message.email, subject: replySubject(siteTitle), body: text });
}

/** A quick reply put in at the caret (replacing a selection); the caret lands after it (MSG-055). */
export function insertAtCaret(
  value: string,
  insert: string,
  start: number,
  end: number,
): { value: string; caret: number } {
  const from = Math.max(0, Math.min(start, value.length));
  const to = Math.max(from, Math.min(end, value.length));
  return { value: value.slice(0, from) + insert + value.slice(to), caret: from + insert.length };
}

/** Composer drafts per message, in memory only while the page is open (MSG-055: never in storage). */
export function createDraftStore() {
  const drafts = new Map<string, string>();
  return {
    get: (id: string) => drafts.get(id) ?? "",
    set: (id: string, text: string) => {
      if (text) drafts.set(id, text);
      else drafts.delete(id);
    },
  };
}

/** The topic choices (MSG-052, OD-242): the owner's topics plus a removed topic the message still has. */
export function topicOptions(topics: readonly string[], current: string | null): string[] {
  if (!current || topics.some((topic) => topicKey(topic) === topicKey(current))) return [...topics];
  return [...topics, current];
}

/** No message at all (MSG-058, `101:4471`), the desktop card and the mobile card (MSG-067). */
export const EMPTY_INBOX = {
  title: "No messages yet",
  description:
    "When someone fills the Let’s Talk form, it lands here. Share your portfolio link to get the first one.",
  action: "Copy portfolio link",
} as const;

/** No search match (MSG-057). */
export const noMatchText = (q: string) => `No messages match “${q}”.`;

/** An empty tab while messages exist (MSG-058). */
export const emptyTabText = (tab: InboxStatus) =>
  tab === "all" ? "Nothing here yet." : `Nothing in ${TAB_NAMES[tab]}.`;

// ----- Settings cards (MSG-063, MSG-064) -----

/** "Delete done messages after" (MSG-063, OD-247): the stored days, or "never" (null: keep). */
export const RETENTION_OPTIONS = [
  { value: "30", label: "30 days" },
  { value: "90", label: "90 days" },
  { value: "180", label: "180 days" },
  { value: "365", label: "1 year" },
  { value: "730", label: "2 years" },
  { value: "never", label: "Never" },
] as const;

/** The keys whose values differ (JSON equality): each is one dirty field in the unsaved-changes store. */
export function changedFields<T extends Record<string, unknown>>(saved: T, draft: T): (keyof T)[] {
  return (Object.keys(draft) as (keyof T)[]).filter(
    (key) => JSON.stringify(saved[key]) !== JSON.stringify(draft[key]),
  );
}

/** A settings PUT 400 (paths `settings.<field>[.<n>]`) as one message per field, the first one winning (MSG-064). */
export function settingsFieldErrors(fieldErrors: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, message] of Object.entries(fieldErrors)) {
    const [root, field] = path.split(".");
    if (root !== "settings" || !field || field in out) continue;
    out[field] = message;
  }
  return out;
}
