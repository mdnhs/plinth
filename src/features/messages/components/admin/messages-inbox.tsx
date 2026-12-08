// client: inbox state, the ?tab/?q/?id URL state (nuqs), the writes with their toasts and Undo, and the delete dialog
"use client";

import { useRouter } from "next/navigation";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { useCallback, useEffect, useRef, useState } from "react";
import { adminFetch, showApiErrorToast, useOnline } from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import { SearchField } from "@/shared/ui/search-field";
import { Tab, Tabs } from "@/shared/ui/tab";
import { toast } from "@/shared/ui/toast";
import {
  INBOX_SEARCH_DEBOUNCE_MS,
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
  const deleteButton = useRef<HTMLButtonElement>(null);
  const focusAfterClose = useRef<string | null>(null);
  const pendingFocus = useRef<string | null>(null);

  // Refs the async handlers read, so an answer is applied to the current list, not the one it started with.
  const state = useRef({ tab, items, counts, selected });
  useEffect(() => {
    state.current = { tab, items, counts, selected };
  }, [tab, items, counts, selected]);

  const writable = online && !busy;

  // ----- The list: read again when the tab or the search changes (the first page came with the page). -----
  const listKey = `${tab}\u0000${q}`;
  const loadedKey = useRef(listKey);
  const listSeq = useRef(0);
  const readList = useCallback(async (nextTab: InboxStatus, nextQ: string) => {
    const seq = ++listSeq.current;
    const res = await adminFetch<InboxPage>(listUrl(nextTab, nextQ));
    if (seq !== listSeq.current) return;
    if (res.ok) {
      setItems(res.data.items);
      setCounts(res.data.counts);
      setCursor(res.data.nextCursor);
    } else showApiErrorToast(res);
  }, []);
  useEffect(() => {
    if (loadedKey.current === listKey) return;
    loadedKey.current = listKey;
    void readList(tab, q);
  }, [listKey, readList, tab, q]);

  const loadMore = useCallback(async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    const res = await adminFetch<InboxPage>(listUrl(tab, q, cursor));
    setLoadingMore(false);
    if (!res.ok) return showApiErrorToast(res);
    setItems((current) => {
      const known = new Set(current.map((item) => item.id));
      return [...current, ...res.data.items.filter((item) => !known.has(item.id))];
    });
    setCounts(res.data.counts);
    setCursor(res.data.nextCursor);
  }, [cursor, loadingMore, tab, q]);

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
      setItems(result.items);
      setCounts(result.counts);
      state.current = { ...now, items: result.items, counts: result.counts };
      return result;
    },
    [],
  );

  const reloadMessage = useCallback(
    async (messageId: string) => {
      const res = await adminFetch<MessageAnswer>(`/api/admin/messages/${messageId}`);
      if (res.ok) {
        const before = state.current.selected;
        take(res.data.message, before ? summaryOf(before) : undefined);
        if (state.current.selected?.id === messageId) setSelected(res.data.message);
      }
      return res;
    },
    [take],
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
    (opened: InboxMessage, change: MessagePatch, quiet = false) => {
      const run = async () => {
        const current = state.current.selected;
        const message = current?.id === opened.id ? current : opened;
        // The silent read write (quiet) leaves the controls enabled.
        if (!quiet) setBusy(true);
        const res = await adminFetch<MessageAnswer>(`/api/admin/messages/${message.id}`, {
          method: "PATCH",
          json: { ...change, version: message.version },
        });
        if (!quiet) setBusy(false);
        if (res.ok) {
          const result = take(res.data.message, summaryOf(message));
          if (state.current.selected?.id === message.id) {
            state.current = { ...state.current, selected: res.data.message };
            setSelected(res.data.message);
          }
          if (result.left && !quiet) {
            // Mark as done on New (or Move to New on Done): the next row is selected and takes the focus (MSG-054).
            pendingFocus.current = result.next;
            setSelected(null);
            void setUrl({ id: result.next });
          }
          router.refresh();
          return;
        }
        if (res.kind === "version_conflict") {
          await reloadMessage(message.id);
          toast({ type: "error", title: "This message changed in another tab." });
          return;
        }
        if (res.kind === "error" && res.status === 404) {
          void readList(state.current.tab, q);
          setSelected(null);
          void setUrl({ id: null }, { history: "replace" });
          toast({ type: "error", title: "This message was deleted." });
          return;
        }
        showApiErrorToast(res);
      };
      return queued(run);
    },
    [take, reloadMessage, readList, q, router, setUrl, queued],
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
      if (state.current.selected) setSelected(null);
      return;
    }
    if (state.current.selected?.id === id) return;
    let cancelled = false;
    void (async () => {
      const res = await adminFetch<MessageAnswer>(`/api/admin/messages/${id}`);
      if (cancelled) return;
      if (res.ok) return setSelected(res.data.message);
      if (res.kind === "error" && res.status === 404) {
        setSelected(null);
        void setUrl({ id: null }, { history: "replace" });
        toast({ type: "error", title: "This message was deleted." });
        return;
      }
      showApiErrorToast(res);
    })();
    return () => {
      cancelled = true;
    };
  }, [id, setUrl]);

  useEffect(() => {
    const target = pendingFocus.current;
    if (!target || selected?.id !== target) return;
    pendingFocus.current = null;
    document
      .querySelector<HTMLButtonElement>(`[data-slot="message-row"][data-id="${target}"]`)
      ?.focus();
  }, [selected, items]);

  const select = (messageId: string) => {
    if (messageId === id) return;
    void setUrl({ id: messageId });
  };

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
      const now = state.current;
      const result = applyAllRead({ items: now.items, counts: now.counts }, res.data.updated);
      setItems(result.items);
      setCounts(result.counts);
      const mine = res.data.updated.find((pair) => pair.id === now.selected?.id);
      if (mine && now.selected)
        setSelected({ ...now.selected, unread: false, version: mine.version });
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
      const now = state.current;
      const result = restoreRow(
        { tab: now.tab, items: now.items, counts: now.counts },
        res.data.message,
        index,
      );
      setItems(result.items);
      setCounts(result.counts);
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
        json: { version: message.version },
      });
      setBusy(false);
      if (res.ok) {
        const now = state.current;
        const result = removeRow({ items: now.items, counts: now.counts }, message.id, message);
        setItems(result.items);
        setCounts(result.counts);
        focusAfterClose.current = result.next;
        pendingFocus.current = result.next;
        setConfirming(false);
        setSelected(null);
        void setUrl({ id: result.next });
        toast({
          type: "success",
          title: "Message deleted",
          description: `From ${message.name}.`,
          action: { label: "Undo", onClick: () => void restore(message, result.index) },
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
    <div data-slot="messages-page" className="flex flex-1 flex-col gap-space-6">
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
            onValueChange={(value) => void setUrl({ tab: value as InboxStatus, id: null })}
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
              <p className="text-body-small text-muted-foreground">Select a message to read it.</p>
            </div>
          )}
        </div>
      )}

      <DeleteMessageDialog
        open={confirming}
        name={selected?.name ?? ""}
        busy={busy}
        disabled={!online}
        onOpenChange={setConfirming}
        onConfirm={() => void remove()}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          if (focusAfterClose.current) return;
          deleteButton.current?.focus();
        }}
      />
    </div>
  );
}
