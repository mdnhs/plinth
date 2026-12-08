// client: inbox state, the ?tab/?q/?id URL state (nuqs), the writes with their toasts and Undo, and the delete dialog
"use client";

import { usePathname, useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  adminFetch,
  showApiErrorToast,
  useMobileAppBar,
  useOnline,
} from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import { SearchField } from "@/shared/ui/search-field";
import { Tab, Tabs } from "@/shared/ui/tab";
import { toast } from "@/shared/ui/toast";
import {
  INBOX_SEARCH_DEBOUNCE_MS,
  isMessageId,
  applyAllRead,
  applyMessage,
  createDraftStore,
  removeRow,
  restoreRow,
  summaryOf,
  tabCountLabel,
  tabName,
} from "../../lib/admin";
import {
  inboxStatuses,
  type InboxCounts,
  type InboxMessage,
  type InboxMessageSummary,
  type InboxPage,
  type InboxStatus,
  type MessagePatch,
} from "../../schemas/messages";
import { DeleteMessageDialog } from "./delete-message-dialog";
import { MessageDetail } from "./message-detail";
import { MessageList } from "./message-list";
import { MessagesEmpty } from "./messages-empty";
import { MobileComposer } from "./mobile-composer";
import { MobileMessageDetail } from "./mobile-message-detail";
import { MobileMessages } from "./mobile-messages";
import { useIsDesktop } from "./use-is-desktop";
import { ReplyComposer } from "./reply-composer";
import { useInboxClock } from "./use-inbox-clock";

const urlKeys = {
  tab: parseAsStringLiteral(inboxStatuses).withDefault("new"),
  q: parseAsString.withDefault(""),
  id: parseAsString,
};

export type MessagesInboxSettings = {
  topics: string[];
  quickReplies: string[];
  contactEmail: string | null;
  siteTitle: string;
  siteUrl: string;
};

export type MessagesInboxProps = {
  initial: InboxPage;
  selected: InboxMessage | null;
  settings: MessagesInboxSettings;
};

type MessageAnswer = { message: InboxMessage };

const listUrl = (tab: InboxStatus, q: string, cursor?: string | null) => {
  const params = new URLSearchParams({ status: tab });
  if (q) params.set("q", q);
  if (cursor) params.set("cursor", cursor);
  return `/api/admin/messages?${params.toString()}`;
};

/** The mobile app bar's Delete (the focus returns there when the delete sheet is cancelled, MSG-096). */
export const MOBILE_DELETE_ID = "message-delete-mobile";
/** Back on the mobile list with no row to land on: the list itself takes the focus. */
const LIST_FOCUS = "list";

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * `/admin/messages` (MSG-050..MSG-059, Figma `95:2162` Content `95:2307`): the page header with "Mark all as read",
 * the New / Done / All tabs with the whole inbox's counts and the search (URL state `?tab`, `?q`, `?id`), the inbox
 * card with the list and the detail pane, the delete confirm and the toasts with Undo. Each write sends the message's
 * version; a 409 reads the message again. After a write the shell's unread badge is refreshed (`router.refresh()`).
 */
export function MessagesInbox({
  initial,
  selected: initialSelected,
  settings,
}: MessagesInboxProps) {
  const router = useRouter();
  const online = useOnline();
  const clock = useInboxClock();
  const [{ tab, q, id }, setUrl] = useQueryStates(urlKeys, { history: "push" });
  const [items, setItems] = useState(initial.items);
  const [counts, setCounts] = useState(initial.counts);
  const [cursor, setCursor] = useState(initial.nextCursor);
  const [loadingMore, setLoadingMore] = useState(false);
  const [selected, setSelected] = useState<InboxMessage | null>(initialSelected);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState(q);
  const [confirming, setConfirming] = useState(false);
  // Composer drafts per message, in memory only (MSG-055); one store for the page's lifetime.
  const [drafts] = useState(createDraftStore);
  // Re-renders the mobile "Open in mail" when the composer text changes (the drafts store is not state).
  const [, setDraftTick] = useState(0);
  const pathname = usePathname();
  const isDesktop = useIsDesktop();
  // Read by the queued writes: on mobile a message that leaves (done, deleted) returns to the list, not the next one.
  const desktop = useRef(isDesktop);
  useEffect(() => {
    desktop.current = isDesktop;
  }, [isDesktop]);
  const deleteButton = useRef<HTMLButtonElement>(null);
  const focusAfterClose = useRef<string | null>(null);
  const pendingFocus = useRef<string | null>(null);
  // Mobile: where the focus goes when the detail closes (the opened row on Back, the next row after done or
  // delete), since the focused control unmounts with the detail (MSG-096).
  const mobileReturnFocus = useRef<string | null>(null);

  // Refs the async handlers read, so an answer is applied to the current list, not the one it started with. Every
  // writer updates them before its state setters: a queued write runs in a microtask, before React commits.
  const state = useRef({ tab, q, id, items, counts, selected });
  useEffect(() => {
    state.current = { tab, q, id, items, counts, selected };
  }, [tab, q, id, items, counts, selected]);
  // `?id` moves at once (the ref too), while `selected` follows when the detail read answers.
  const goTo = useCallback(
    (nextId: string | null, history?: "replace") => {
      state.current = { ...state.current, id: nextId };
      void setUrl({ id: nextId }, history ? { history } : undefined);
    },
    [setUrl],
  );
  /** The written message is the owner's current pick: both the URL and the open detail still show it. */
  const isCurrent = (messageId: string) =>
    state.current.id === messageId && state.current.selected?.id === messageId;
  // The newest version the page has seen per message, from every read and every answer: each write sends it.
  const versions = useRef(new Map<string, number>());
  const see = useCallback((list: readonly { id: string; version: number }[]) => {
    for (const { id: key, version } of list)
      versions.current.set(key, Math.max(versions.current.get(key) ?? 0, version));
  }, []);
  // A write sends the newest version seen anywhere (a list read included), not the version of the copy on screen,
  // so it can overwrite another tab's edit of that message that this page only saw in a list read; the writes are
  // field-level (read, status, topic, delete). A page that missed that version gets the 409 path instead (the
  // message is read again and the owner is told it changed in another tab).
  const versionOf = (message: { id: string; version: number }) =>
    Math.max(message.version, versions.current.get(message.id) ?? 0);
  const setList = useCallback(
    (next: { items: InboxMessageSummary[]; counts: InboxCounts }) => {
      see(next.items);
      state.current = { ...state.current, items: next.items, counts: next.counts };
      setItems(next.items);
      setCounts(next.counts);
    },
    [see],
  );
  const setOpen = useCallback(
    (message: InboxMessage | null) => {
      if (message) see([message]);
      state.current = { ...state.current, selected: message };
      setSelected(message);
    },
    [see],
  );

  const writable = online && !busy;

  // ----- The list: read again when the tab or the search changes (the first page came with the page). -----
  const listKey = `${tab}\u0000${q}`;
  const loadedKey = useRef(listKey);
  const listSeq = useRef(0);
  const readList = useCallback(
    async (nextTab: InboxStatus, nextQ: string) => {
      const seq = ++listSeq.current;
      const res = await adminFetch<InboxPage>(listUrl(nextTab, nextQ));
      if (seq !== listSeq.current) return;
      if (res.ok) {
        setList(res.data);
        setCursor(res.data.nextCursor);
      } else showApiErrorToast(res);
    },
    [setList],
  );
  useEffect(() => {
    if (loadedKey.current === listKey) return;
    loadedKey.current = listKey;
    void readList(tab, q);
  }, [listKey, readList, tab, q]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    // A tab or search change while the page loads makes its answer stale (the same guard as readList).
    const seq = listSeq.current;
    setLoadingMore(true);
    const res = await adminFetch<InboxPage>(listUrl(tab, q, cursor));
    setLoadingMore(false);
    if (seq !== listSeq.current) return;
    if (!res.ok) return showApiErrorToast(res);
    const known = new Set(state.current.items.map((item) => item.id));
    setList({
      items: [...state.current.items, ...res.data.items.filter((item) => !known.has(item.id))],
      counts: res.data.counts,
    });
    setCursor(res.data.nextCursor);
  }, [cursor, loadingMore, tab, q, setList]);

  // ----- Search: the field updates `?q=` after a 250 ms pause (replace), and follows Back / Forward. -----
  const typed = useRef(q);
  useEffect(() => {
    if (q === typed.current) return;
    typed.current = q;
    setSearch(q);
  }, [q]);
  useEffect(() => {
    const value = search.trim();
    if (value === typed.current) return;
    const timer = setTimeout(() => {
      typed.current = value;
      void setUrl({ q: value || null }, { history: "replace" });
    }, INBOX_SEARCH_DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [search, setUrl]);

  // ----- A write's answer applied to the list, the detail and the shell badge. -----
  const take = useCallback(
    (message: InboxMessage, previous?: Pick<InboxMessageSummary, "status" | "unread">) => {
      const now = state.current;
      const result = applyMessage(
        { tab: now.tab, items: now.items, counts: now.counts },
        message,
        previous,
      );
      setList(result);
      return result;
    },
    [setList],
  );

  const reloadMessage = useCallback(
    async (messageId: string) => {
      const res = await adminFetch<MessageAnswer>(`/api/admin/messages/${messageId}`);
      if (res.ok) {
        // The state before: the listed row, else the open message (as patch does).
        const listed = state.current.items.find((item) => item.id === messageId);
        const before = state.current.selected;
        take(
          res.data.message,
          listed ?? (before?.id === messageId ? summaryOf(before) : undefined),
        );
        if (state.current.selected?.id === messageId) setOpen(res.data.message);
      }
      return res;
    },
    [take, setOpen],
  );

  // Writes to messages run one after the other, each with the newest version the page holds, so the silent "read"
  // write of an opened message never makes the owner's next click a 409.
  const writes = useRef<Promise<unknown>>(Promise.resolve());
  const queued = useCallback(<T,>(run: () => Promise<T>): Promise<T> => {
    const next = writes.current.then(run, run);
    writes.current = next;
    return next;
  }, []);
  const patch = useCallback(
    (opened: InboxMessageSummary, change: MessagePatch, quiet = false) => {
      const run = async (): Promise<boolean> => {
        // The state before this write: the listed row, else the open message, else what was clicked.
        const current = state.current.selected;
        const message = current?.id === opened.id ? current : opened;
        const listed = state.current.items.find((item) => item.id === opened.id);
        // The silent read write (quiet) leaves the controls enabled.
        if (!quiet) setBusy(true);
        const res = await adminFetch<MessageAnswer>(`/api/admin/messages/${message.id}`, {
          method: "PATCH",
          json: { ...change, version: versionOf(message) },
        });
        if (!quiet) setBusy(false);
        if (res.ok) {
          const result = take(res.data.message, listed ?? summaryOf(message));
          see([res.data.message]);
          if (state.current.selected?.id === message.id) setOpen(res.data.message);
          // Only while the written message is still the owner's pick (URL and detail): a queued write never takes
          // away a newer pick, even one whose detail read has not answered yet.
          const stillOpen = isCurrent(message.id);
          if (result.left && !quiet && stillOpen) {
            // Mark as done on New (or Move to New on Done): the next row is selected and takes the focus (MSG-054);
            // on mobile the detail closes back to the list (MSG-066).
            const next = desktop.current ? result.next : null;
            pendingFocus.current = next;
            // Mobile: back on the list, the focus goes to the row after the one that left (else the list).
            if (!desktop.current) mobileReturnFocus.current = result.next ?? LIST_FOCUS;
            setOpen(null);
            goTo(next);
          }
          router.refresh();
          return true;
        }
        if (res.kind === "version_conflict") {
          await reloadMessage(message.id);
          toast({ type: "error", title: "This message changed in another tab." });
          return false;
        }
        if (res.kind === "error" && res.status === 404) {
          void readList(state.current.tab, state.current.q);
          if (isCurrent(message.id)) {
            setOpen(null);
            goTo(null, "replace");
          }
          toast({ type: "error", title: "This message was deleted." });
          return false;
        }
        showApiErrorToast(res);
        return false;
      };
      return queued(run);
    },
    [take, reloadMessage, readList, router, goTo, queued, see, setOpen],
  );

  // ----- Selection: ?id opens the message; an unread one is marked read once (MSG-053). -----
  const markedRead = useRef(new Set<string>());
  useEffect(() => {
    if (!selected || !selected.unread || !online || markedRead.current.has(selected.id)) return;
    markedRead.current.add(selected.id);
    void patch(selected, { read: true }, true);
  }, [selected, online, patch]);

  useEffect(() => {
    if (!id) {
      if (state.current.selected) setOpen(null);
      return;
    }
    if (state.current.selected?.id === id) return;
    let cancelled = false;
    void (async () => {
      // A hand-edited ?id that cannot be a message id is not sent anywhere: it reads as deleted.
      const res = isMessageId(id)
        ? await adminFetch<MessageAnswer>(`/api/admin/messages/${encodeURIComponent(id)}`)
        : ({ ok: false, kind: "error", status: 404, code: "not_found", message: "" } as const);
      if (cancelled) return;
      if (res.ok) return setOpen(res.data.message);
      if (res.kind === "error" && res.status === 404) {
        setOpen(null);
        goTo(null, "replace");
        toast({ type: "error", title: "This message was deleted." });
        return;
      }
      showApiErrorToast(res);
    })();
    return () => {
      cancelled = true;
    };
  }, [id, goTo, setOpen]);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target || selected?.id !== target) return;
    pendingFocus.current = null;
    document
      .querySelector<HTMLButtonElement>(`[data-slot="message-row"][data-id="${target}"]`)
      ?.focus();
  }, [selected, items]);

  // ----- Mobile: the list scroll is kept while a message is open, and restored on Back (MSG-066). -----
  const mobileRoot = useRef<HTMLDivElement>(null);
  const listScroll = useRef<number | null>(null);
  const scroller = () => {
    for (let el = mobileRoot.current?.parentElement ?? null; el; el = el.parentElement) {
      const overflow = getComputedStyle(el).overflowY;
      if ((overflow === "auto" || overflow === "scroll") && el.scrollHeight > el.clientHeight)
        return el;
    }
    return document.scrollingElement as HTMLElement | null;
  };
  const showMobileDetail = !isDesktop && Boolean(selected);
  /** Focuses a mobile row by id (or the list when it is gone or `LIST_FOCUS`). */
  const focusMobileTarget = (target: string) => {
    const row =
      target === LIST_FOCUS
        ? null
        : mobileRoot.current?.querySelector<HTMLElement>(
            `[data-slot="mobile-message-row"][data-id="${target}"]`,
          );
    (
      row ?? mobileRoot.current?.querySelector<HTMLElement>('[data-slot="mobile-message-list"]')
    )?.focus({ preventScroll: true });
  };
  useLayoutEffect(() => {
    const el = scroller();
    if (!el || isDesktop) return;
    if (showMobileDetail) el.scrollTop = 0;
    else if (listScroll.current !== null) {
      el.scrollTop = listScroll.current;
      listScroll.current = null;
    }
    const target = mobileReturnFocus.current;
    if (showMobileDetail || !target) return;
    mobileReturnFocus.current = null;
    focusMobileTarget(target);
  }, [showMobileDetail, isDesktop]);

  const select = (messageId: string) => {
    if (messageId === state.current.id) return;
    if (!isDesktop) {
      listScroll.current = scroller()?.scrollTop ?? null;
      // Back (in-app or the browser's) lands the focus on the row that was opened.
      mobileReturnFocus.current = messageId;
    }
    goTo(messageId);
  };

  // The mobile detail's app bar: "Message", Back to the list, the trailing Delete; no tab bar (`109:5263`).
  useEffect(() => {
    if (!showMobileDetail) return;
    useMobileAppBar.getState().setDetail(pathname, {
      title: "Message",
      onBack: () => goTo(null),
      trailing: {
        id: MOBILE_DELETE_ID,
        label: "Delete message",
        icon: "delete-02",
        disabled: !writable,
        onClick: () => {
          focusAfterClose.current = null;
          setConfirming(true);
        },
      },
      hideTabBar: true,
    });
    return () => useMobileAppBar.getState().clearDetail(pathname);
  }, [showMobileDetail, pathname, writable, goTo]);

  // ----- Mark all as read (MSG-053). -----
  const markAll = () =>
    queued(async () => {
      setBusy(true);
      const res = await adminFetch<{ count: number; updated: { id: string; version: number }[] }>(
        "/api/admin/messages/read-all",
        { method: "POST", json: {} },
      );
      setBusy(false);
      if (!res.ok) return showApiErrorToast(res);
      see(res.data.updated);
      const now = state.current;
      setList(applyAllRead({ items: now.items, counts: now.counts }, res.data.updated));
      const mine = res.data.updated.find((pair) => pair.id === now.selected?.id);
      if (mine && now.selected) setOpen({ ...now.selected, unread: false, version: mine.version });
      toast({ type: "success", title: "All messages marked as read" });
      router.refresh();
    });

  // ----- Delete with Undo (MSG-056). -----
  const restore = async (message: InboxMessage, index: number) => {
    const res = await adminFetch<MessageAnswer>(`/api/admin/messages/${message.id}/restore`, {
      method: "POST",
      json: {},
    });
    if (res.ok) {
      see([res.data.message]);
      const now = state.current;
      setList(
        restoreRow({ tab: now.tab, items: now.items, counts: now.counts }, res.data.message, index),
      );
      toast({ type: "success", title: "Message restored" });
      router.refresh();
      return;
    }
    if (res.kind === "error" && res.status === 404) {
      toast({ type: "error", title: "This message can no longer be restored." });
      return;
    }
    showApiErrorToast(res);
  };

  const remove = () =>
    queued(async () => {
      const message = state.current.selected;
      if (!message) return;
      setBusy(true);
      const res = await adminFetch<{ ok: true }>(`/api/admin/messages/${message.id}`, {
        method: "DELETE",
        json: { version: versionOf(message) },
      });
      setBusy(false);
      if (res.ok) {
        const now = state.current;
        const result = removeRow({ items: now.items, counts: now.counts }, message.id, message);
        setList(result);
        setConfirming(false);
        // The selection moves on only while the deleted message is still the owner's pick (URL and detail).
        if (isCurrent(message.id)) {
          // Desktop selects the next row; mobile returns to the list, where the Undo toast shows (MSG-066).
          const next = desktop.current ? result.next : null;
          // A non-null value tells the sheet's close not to refocus the (now gone) Delete; on mobile the close
          // focuses the row after the deleted one (the sheet's focus trap ends only then).
          focusAfterClose.current = desktop.current
            ? (next ?? LIST_FOCUS)
            : (result.next ?? LIST_FOCUS);
          pendingFocus.current = next;
          if (!desktop.current) mobileReturnFocus.current = result.next ?? LIST_FOCUS;
          setOpen(null);
          goTo(next);
        }
        toast({
          type: "success",
          title: "Message deleted",
          description: (
            <>
              From <bdi>{message.name}</bdi>.
            </>
          ),
          action: {
            label: "Undo",
            onClick: () => void restore(message, result.index),
            offlineDisabled: true,
          },
        });
        router.refresh();
        return;
      }
      setConfirming(false);
      if (res.kind === "version_conflict") {
        await reloadMessage(message.id);
        toast({ type: "error", title: "This message changed in another tab." });
        return;
      }
      showApiErrorToast(res);
    });

  // ----- Copy (MSG-052, MSG-058). -----
  const copyEmail = async () => {
    if (!selected) return;
    if (await copyText(selected.email)) toast({ type: "success", title: "Email copied" });
    else toast({ type: "error", title: "Couldn't copy the email address" });
  };
  const copyLink = async () => {
    if (await copyText(settings.siteUrl)) toast({ type: "success", title: "Link copied" });
    else toast({ type: "error", title: "Couldn't copy the link" });
  };

  const inboxEmpty = counts.all === 0 && !q && items.length === 0;

  return (
    <div className="flex flex-1 flex-col">
      <div data-slot="messages-page" className="hidden flex-1 flex-col gap-space-6 lg:flex">
        <div
          data-slot="messages-header"
          className="flex flex-wrap items-end justify-between gap-space-4"
        >
          <div className="flex min-w-px flex-1 flex-col gap-space-1">
            <h1 className="text-heading-admin-page text-foreground">Messages</h1>
            <p className="text-body-small text-foreground-secondary">
              Sent from the Let’s Talk form on your site.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-space-2">
            <Button
              variant="ghost"
              leadingIcon="tick-02"
              data-slot="messages-mark-all"
              disabled={!writable || counts.unread === 0}
              onClick={() => void markAll()}
            >
              Mark all as read
            </Button>
          </div>
        </div>

        <div
          data-slot="messages-toolbar"
          className="flex items-end gap-space-3 border-b border-border"
        >
          {/* Tabs 95:2325: the tablist fills the toolbar left of the search (812 at 1440). */}
          <div className="flex min-w-px flex-1 [&>[role=tablist]]:flex-1">
            <Tabs
              value={tab}
              onValueChange={(value) => {
                state.current = { ...state.current, id: null };
                void setUrl({ tab: value as InboxStatus, id: null });
              }}
              label="Message status"
              gap={24}
            >
              {inboxStatuses.map((status) => (
                // Named "New, 2 messages" (MSG-096) from its own text: a comma after the label and the
                // hidden "messages" after the count.
                <Tab
                  key={status}
                  value={status}
                  count={counts[status]}
                  countLabel={tabCountLabel(counts[status])}
                >
                  {tabName(status)}
                  <span className="sr-only">,</span>
                </Tab>
              ))}
            </Tabs>
          </div>
          <div data-slot="messages-search" className="flex w-[280px] shrink-0 pb-space-2">
            <SearchField
              value={search}
              onChange={setSearch}
              placeholder="Search name, email or topic…"
              label="Search messages"
            />
          </div>
        </div>

        {inboxEmpty ? (
          <MessagesEmpty onCopyLink={() => void copyLink()} />
        ) : (
          <div
            data-slot="messages-inbox"
            className="flex h-[640px] w-full overflow-hidden rounded-xl border border-border bg-card shadow-sm"
          >
            <MessageList
              items={items}
              selectedId={selected?.id ?? id}
              tab={tab}
              q={q}
              clock={clock}
              hasMore={Boolean(cursor)}
              loadingMore={loadingMore}
              onSelect={select}
              onLoadMore={() => void loadMore()}
              onClearSearch={() => {
                typed.current = "";
                setSearch("");
                void setUrl({ q: null }, { history: "replace" });
              }}
            />
            {selected ? (
              <MessageDetail
                key={selected.id}
                message={selected}
                topics={settings.topics}
                clock={clock}
                writable={writable}
                deleteRef={deleteButton}
                onPatch={(change) => void patch(selected, change)}
                onDelete={() => {
                  focusAfterClose.current = null;
                  setConfirming(true);
                }}
                onCopyEmail={() => void copyEmail()}
                composer={
                  <ReplyComposer
                    message={selected}
                    quickReplies={settings.quickReplies}
                    from={settings.contactEmail}
                    siteTitle={settings.siteTitle}
                    draft={drafts.get(selected.id)}
                    onDraftChange={(text) => drafts.set(selected.id, text)}
                  />
                }
              />
            ) : (
              <div
                data-slot="message-detail-none"
                className="flex min-w-px flex-1 items-center justify-center p-space-6"
              >
                <p className="text-body-small text-muted-foreground">
                  Select a message to read it.
                </p>
              </div>
            )}
          </div>
        )}
      </div>

      <div ref={mobileRoot} className="flex flex-col lg:hidden">
        {/* The mobile app bar shows the title; the page keeps its level-one heading for assistive tech. */}
        <h1 className="sr-only">Messages</h1>
        <div className={showMobileDetail ? "hidden" : "contents"}>
          <MobileMessages
            items={items}
            counts={counts}
            tab={tab}
            q={q}
            search={search}
            clock={clock}
            writable={writable}
            hasMore={Boolean(cursor)}
            loadingMore={loadingMore}
            empty={inboxEmpty}
            onSearch={setSearch}
            onTab={(value) => {
              state.current = { ...state.current, id: null };
              void setUrl({ tab: value, id: null });
            }}
            onSelect={select}
            onDone={(item) => patch(item, { status: "done" })}
            onLoadMore={() => void loadMore()}
            onClearSearch={() => {
              typed.current = "";
              setSearch("");
              void setUrl({ q: null }, { history: "replace" });
            }}
            onCopyLink={() => void copyLink()}
          />
        </div>
        {showMobileDetail && selected ? (
          <MobileMessageDetail
            key={selected.id}
            message={selected}
            topics={settings.topics}
            clock={clock}
            writable={writable}
            siteTitle={settings.siteTitle}
            draft={drafts.get(selected.id)}
            onPatch={(change) => void patch(selected, change)}
            onCopyEmail={() => void copyEmail()}
            composer={
              <MobileComposer
                message={selected}
                quickReplies={settings.quickReplies}
                siteTitle={settings.siteTitle}
                draft={drafts.get(selected.id)}
                onDraftChange={(text) => {
                  drafts.set(selected.id, text);
                  setDraftTick((n) => n + 1);
                }}
              />
            }
          />
        ) : null}
      </div>

      <DeleteMessageDialog
        variant={isDesktop ? "dialog" : "sheet"}
        open={confirming}
        name={selected?.name ?? ""}
        busy={busy}
        disabled={!online}
        onOpenChange={setConfirming}
        onConfirm={() => void remove()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (focusAfterClose.current) {
            if (!isDesktop) focusMobileTarget(focusAfterClose.current);
            return;
          }
          // Cancel: back to the Delete that opened it (the desktop button, or the mobile app bar's).
          (isDesktop ? deleteButton.current : document.getElementById(MOBILE_DELETE_ID))?.focus();
        }}
      />
    </div>
  );
}
