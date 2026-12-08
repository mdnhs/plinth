import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { NuqsTestingAdapter, type UrlUpdateEvent } from "nuqs/adapters/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster, toast } from "@/shared/ui/toast";
import { MessagesInbox } from "../components/admin/messages-inbox";
import type { InboxMessage, InboxMessageSummary, InboxPage } from "../schemas/messages";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh, push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/admin/messages",
}));

const A = "00000000-0000-4000-8000-00000000000a";
const B = "00000000-0000-4000-8000-00000000000b";
const C = "00000000-0000-4000-8000-00000000000c";

function message(id: string, name: string, patch: Partial<InboxMessage> = {}): InboxMessage {
  return {
    id,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    firstLine: `${name} line`,
    body: `${name} line`,
    topic: null,
    status: "new",
    unread: true,
    source: "section",
    readAt: null,
    doneAt: null,
    createdAt: "2026-11-26T10:00:00.000Z",
    version: 1,
    ...patch,
  };
}
const summary = (m: InboxMessage): InboxMessageSummary => ({
  id: m.id,
  name: m.name,
  email: m.email,
  firstLine: m.firstLine,
  topic: m.topic,
  status: m.status,
  unread: m.unread,
  createdAt: m.createdAt,
  version: m.version,
});

/** A fetch whose answers the test gives, one call at a time. */
type Call = {
  url: string;
  method: string;
  body: unknown;
  answer: (status: number, json: unknown) => void;
};
let calls: Call[] = [];
function fetchQueue() {
  calls = [];
  globalThis.fetch = vi.fn(
    (input: RequestInfo | URL, init?: RequestInit) =>
      new Promise<Response>((resolve) => {
        calls.push({
          url: String(input),
          method: init?.method ?? "GET",
          body: init?.body ? JSON.parse(String(init.body)) : undefined,
          answer: (status, json) =>
            resolve(
              new Response(JSON.stringify(json), {
                status,
                headers: { "content-type": "application/json" },
              }),
            ),
        });
      }),
  ) as typeof fetch;
}
async function call(method: string, path: string): Promise<Call> {
  let found: Call | undefined;
  await waitFor(() => {
    found = calls.find((c) => c.method === method && c.url.endsWith(path));
    expect(found).toBeTruthy();
  });
  calls = calls.filter((c) => c !== found);
  return found!;
}
const answer = async (c: Call, status: number, json: unknown) => {
  await act(async () => {
    c.answer(status, json);
  });
};

let urls: UrlUpdateEvent[] = [];
function renderInbox(search: string, page: InboxPage, selected: InboxMessage | null) {
  urls = [];
  return render(
    <NuqsTestingAdapter searchParams={search} onUrlUpdate={(event) => urls.push(event)} hasMemory>
      <MessagesInbox
        initial={page}
        selected={selected}
        settings={{
          topics: [],
          quickReplies: [],
          contactEmail: null,
          siteTitle: "Site",
          siteUrl: "https://example.test",
        }}
      />
      <Toaster />
    </NuqsTestingAdapter>,
  );
}
const row = (id: string) =>
  document.querySelector<HTMLButtonElement>(`[data-slot="message-row"][data-id="${id}"]`)!;

describe("MessagesInbox queued writes", () => {
  beforeEach(() => fetchQueue());
  afterEach(() => {
    cleanup();
    toast.dismissAll();
    vi.clearAllMocks();
  });

  it("[MSG-053] a row opened while Mark all as read runs sends its read write with the newest version the page has seen (no false 409, the unread count stays 0)", async () => {
    const user = userEvent.setup();
    const a = message(A, "Sample sender A");
    const b = message(B, "Sample sender B");
    renderInbox(
      "?tab=new",
      {
        items: [summary(a), summary(b)],
        counts: { new: 2, done: 0, all: 2, unread: 2 },
        nextCursor: null,
      },
      null,
    );
    await user.click(screen.getByRole("button", { name: "Mark all as read" }));
    const readAll = await call("POST", "/api/admin/messages/read-all");
    await user.click(row(A));
    const open = await call("GET", `/api/admin/messages/${A}`);
    await answer(readAll, 200, {
      count: 2,
      updated: [
        { id: A, version: 2 },
        { id: B, version: 2 },
      ],
    });
    // The detail read started before Mark all as read finished: it still carries version 1 and unread.
    await answer(open, 200, { message: a });
    await screen.findByRole("region", { name: "Sample sender A" });
    const read = await call("PATCH", `/api/admin/messages/${A}`);
    expect(read.body).toEqual({ read: true, version: 2 });
    await answer(read, 200, {
      message: { ...a, unread: false, readAt: "2026-11-26T11:00:00.000Z", version: 3 },
    });
    expect(screen.queryByText("This message changed in another tab.")).toBeNull();
    expect(screen.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
    expect(row(A).dataset.state).toBe("read");
    expect(row(B).dataset.state).toBe("read");
  });

  it("[MSG-054] a Mark as done answered after the owner opened another row does not move the selection", async () => {
    const user = userEvent.setup();
    const a = message(A, "Sample sender A", { unread: false });
    const b = message(B, "Sample sender B", { unread: false });
    const c = message(C, "Sample sender C", { unread: false });
    renderInbox(
      `?tab=new&id=${A}`,
      {
        items: [summary(a), summary(b), summary(c)],
        counts: { new: 3, done: 0, all: 3, unread: 0 },
        nextCursor: null,
      },
      a,
    );
    await user.click(screen.getByRole("button", { name: "Mark as done" }));
    const done = await call("PATCH", `/api/admin/messages/${A}`);
    await user.click(row(C));
    await answer(await call("GET", `/api/admin/messages/${C}`), 200, { message: c });
    await screen.findByRole("region", { name: "Sample sender C" });
    const before = urls.length;
    await answer(done, 200, {
      message: { ...a, status: "done", doneAt: "2026-11-26T11:00:00.000Z", version: 2 },
    });
    await waitFor(() => expect(row(A)).toBeNull());
    // Without the guard the done write would select the row after A (Sample sender B).
    expect(urls.slice(before).some((event) => event.queryString.includes(B))).toBe(false);
    expect(screen.getByRole("region", { name: "Sample sender C" })).toBeInTheDocument();
  });
  it("[MSG-054] a Mark as done answered while the newer pick is still loading does not move the selection", async () => {
    const user = userEvent.setup();
    const a = message(A, "Sample sender A", { unread: false });
    const b = message(B, "Sample sender B", { unread: false });
    const c = message(C, "Sample sender C", { unread: false });
    renderInbox(
      `?tab=new&id=${A}`,
      {
        items: [summary(a), summary(b), summary(c)],
        counts: { new: 3, done: 0, all: 3, unread: 0 },
        nextCursor: null,
      },
      a,
    );
    await user.click(screen.getByRole("button", { name: "Mark as done" }));
    const done = await call("PATCH", `/api/admin/messages/${A}`);
    await user.click(row(C));
    const openC = await call("GET", `/api/admin/messages/${C}`);
    const before = urls.length;
    // The done answer arrives first; C's detail read is still pending.
    await answer(done, 200, {
      message: { ...a, status: "done", doneAt: "2026-11-26T11:00:00.000Z", version: 2 },
    });
    await waitFor(() => expect(row(A)).toBeNull());
    expect(urls.slice(before).some((event) => event.queryString.includes(B))).toBe(false);
    await answer(openC, 200, { message: c });
    await screen.findByRole("region", { name: "Sample sender C" });
    expect(calls.some((c2) => c2.url.endsWith(`/api/admin/messages/${B}`))).toBe(false);
  });
  it("[MSG-056] a delete answered after a newer pick (its detail read still pending) does not move the selection", async () => {
    const user = userEvent.setup();
    const a = message(A, "Sample sender A", { unread: false });
    const b = message(B, "Sample sender B", { unread: false });
    const c = message(C, "Sample sender C", { unread: false });
    renderInbox(
      `?tab=new&id=${A}`,
      {
        items: [summary(a), summary(b), summary(c)],
        counts: { new: 3, done: 0, all: 3, unread: 0 },
        nextCursor: null,
      },
      a,
    );
    await user.click(screen.getByRole("button", { name: "Delete message" }));
    await user.click(
      within(screen.getByRole("alertdialog")).getByRole("button", { name: "Delete message" }),
    );
    const remove = await call("DELETE", `/api/admin/messages/${A}`);
    // The modal dialog blocks pointer picks; a newer pick still arrives by other means (Back / Forward to another
    // ?id), simulated here with a DOM click on row C.
    fireEvent.click(row(C));
    const openC = await call("GET", `/api/admin/messages/${C}`);
    const before = urls.length;
    await answer(remove, 200, { ok: true });
    await waitFor(() => expect(row(A)).toBeNull());
    expect(urls.slice(before).some((event) => event.queryString.includes(B))).toBe(false);
    await answer(openC, 200, { message: c });
    await screen.findByRole("region", { name: "Sample sender C" });
  });
});
