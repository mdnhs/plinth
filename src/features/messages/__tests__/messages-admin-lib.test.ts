import { describe, expect, it } from "vitest";
import {
  INBOX_SEARCH_DEBOUNCE_MS,
  UNDO_TOAST_MS,
  applyAllRead,
  applyMessage,
  composerMailto,
  createDraftStore,
  deleteDescription,
  emptyTabText,
  insertAtCaret,
  RETENTION_OPTIONS,
  changedFields,
  noMatchText,
  readInboxSearch,
  settingsFieldErrors,
  removeRow,
  restoreRow,
  rowLabel,
  tabLabel,
  topicOptions,
} from "../lib/admin";
import { replyMailto } from "../lib/mailto";
import type { InboxCounts, InboxMessage, InboxMessageSummary } from "../schemas/messages";

let n = 0;
function row(name: string, patch: Partial<InboxMessageSummary> = {}): InboxMessageSummary {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-0000000000${String(n).padStart(2, "0")}`,
    name,
    email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`,
    firstLine: `${name} first line`,
    topic: null,
    status: "new",
    unread: true,
    createdAt: "2026-11-26T10:24:00.000Z",
    version: 1,
    ...patch,
  };
}
function full(summary: InboxMessageSummary, patch: Partial<InboxMessage> = {}): InboxMessage {
  return {
    ...summary,
    body: summary.firstLine,
    source: "section",
    readAt: summary.unread ? null : "2026-11-26T10:30:00.000Z",
    doneAt: summary.status === "done" ? "2026-11-26T11:00:00.000Z" : null,
    ...patch,
  };
}
const counts = (patch: Partial<InboxCounts> = {}): InboxCounts => ({
  new: 2,
  done: 5,
  all: 7,
  unread: 2,
  ...patch,
});

describe("messages admin lib", () => {
  it("[MSG-050] the URL state reads ?tab, ?q and ?id with New as the default tab and a 250 ms search debounce", () => {
    expect(readInboxSearch({})).toEqual({ tab: "new", q: "", id: null });
    expect(readInboxSearch({ tab: "all", q: "  job ", id: "abc" })).toEqual({
      tab: "all",
      q: "job",
      id: "abc",
    });
    expect(readInboxSearch({ tab: "spam", q: ["a", "b"], id: ["x"] })).toEqual({
      tab: "new",
      q: "a",
      id: "x",
    });
    expect(readInboxSearch({ q: "x".repeat(150) }).q).toHaveLength(100);
    expect(INBOX_SEARCH_DEBOUNCE_MS).toBe(250);
  });

  it("[MSG-096] each tab is named with its count ('New, 2 messages', 'Done, 1 message')", () => {
    expect(tabLabel("new", counts())).toBe("New, 2 messages");
    expect(tabLabel("done", counts({ done: 1 }))).toBe("Done, 1 message");
    expect(tabLabel("all", counts())).toBe("All, 7 messages");
  });

  it("[MSG-051] a row button is named '<Name>, <unread|read>, <time>: <first line>'", () => {
    const a = row("Sample sender A", { firstLine: "A frontend role at your team" });
    expect(rowLabel(a, "10:24")).toBe(
      "Sample sender A, unread, 10:24: A frontend role at your team",
    );
    expect(rowLabel({ ...a, unread: false }, "Mon")).toBe(
      "Sample sender A, read, Mon: A frontend role at your team",
    );
  });

  it("[MSG-054] marking done on New removes the row, selects the next row and moves the counts", () => {
    const a = row("A", { unread: false });
    const b = row("B");
    const c = row("C");
    const result = applyMessage(
      { tab: "new", items: [a, b, c], counts: counts({ new: 3, done: 0, all: 3, unread: 2 }) },
      full({ ...b, unread: false }, { status: "done", version: 2 }),
    );
    expect(result.items.map((i) => i.id)).toEqual([a.id, c.id]);
    expect(result.left).toBe(true);
    expect(result.next).toBe(c.id);
    expect(result.counts).toEqual({ new: 2, done: 1, all: 3, unread: 1 });
    // The last row leaving selects the row before it; the only row leaving selects nothing.
    expect(
      applyMessage(
        { tab: "new", items: [a, c], counts: counts() },
        full(c, { status: "done", version: 2 }),
      ).next,
    ).toBe(a.id);
    expect(
      applyMessage({ tab: "new", items: [c], counts: counts() }, full(c, { status: "done" })).next,
    ).toBeNull();
  });

  it("[MSG-054] on Done a message moved to New leaves the list; on All it is updated in place", () => {
    const d = row("D", { status: "done", unread: false });
    const moved = full({ ...d, status: "new" }, { doneAt: null, version: 2 });
    const onDone = applyMessage({ tab: "done", items: [d], counts: counts() }, moved);
    expect(onDone.items).toEqual([]);
    expect(onDone.counts).toMatchObject({ new: 3, done: 4, all: 7, unread: 2 });
    const onAll = applyMessage({ tab: "all", items: [d], counts: counts() }, moved);
    expect(onAll.left).toBe(false);
    expect(onAll.items[0]).toMatchObject({ id: d.id, status: "new", version: 2, unread: false });
  });

  it("[MSG-053] opening an unread message drops it from the unread count; Mark all as read takes the new versions", () => {
    const a = row("A");
    const b = row("B");
    const read = applyMessage(
      { tab: "new", items: [a, b], counts: counts() },
      full({ ...a, unread: false }, { version: 2 }),
    );
    expect(read.counts.unread).toBe(1);
    expect(read.items[0]).toMatchObject({ unread: false, version: 2 });
    const all = applyAllRead({ items: [a, b], counts: counts() }, [
      { id: a.id, version: 5 },
      { id: b.id, version: 3 },
    ]);
    expect(all.items.map((i) => [i.unread, i.version])).toEqual([
      [false, 5],
      [false, 3],
    ]);
    expect(all.counts.unread).toBe(0);
  });

  it("[MSG-056] a delete removes the row and selects the next; Undo puts it back at its place", () => {
    const a = row("A");
    const b = row("B", { unread: false, status: "done" });
    const c = row("C");
    const removed = removeRow({ items: [a, b, c], counts: counts() }, b.id);
    expect(removed.items.map((i) => i.id)).toEqual([a.id, c.id]);
    expect(removed.index).toBe(1);
    expect(removed.next).toBe(c.id);
    expect(removed.counts).toEqual({ new: 2, done: 4, all: 6, unread: 2 });
    const back = restoreRow(
      { tab: "all", items: removed.items, counts: removed.counts },
      full(b),
      removed.index,
    );
    expect(back.items.map((i) => i.id)).toEqual([a.id, b.id, c.id]);
    expect(back.counts).toEqual(counts());
    // A restored message that no longer belongs to the tab is counted but not listed.
    const other = restoreRow(
      { tab: "new", items: removed.items, counts: removed.counts },
      full(b),
      1,
    );
    expect(other.items.map((i) => i.id)).toEqual([a.id, c.id]);
    expect(deleteDescription("Sample sender A")).toBe(
      "The message from Sample sender A will be permanently removed.",
    );
    expect(UNDO_TOAST_MS).toBe(5000);
  });

  it("[MSG-055] the composer link is replyMailto of the sender, the site subject and the text; quick replies insert at the caret; drafts stay in memory per message", () => {
    const message = full(row("Sample sender A", { email: "sender.a@example.com" }));
    expect(composerMailto(message, "Alex Rivera", "Hi & thanks?\nSee you")).toBe(
      replyMailto({
        to: "sender.a@example.com",
        subject: "Re: your message on Alex Rivera",
        body: "Hi & thanks?\nSee you",
      }),
    );
    expect(insertAtCaret("Hello world", "dear ", 6, 6)).toEqual({
      value: "Hello dear world",
      caret: 11,
    });
    expect(insertAtCaret("Hello world", "there", 6, 11)).toEqual({
      value: "Hello there",
      caret: 11,
    });
    expect(insertAtCaret("", "Thanks, will reply soon", 0, 0).value).toBe(
      "Thanks, will reply soon",
    );
    const drafts = createDraftStore();
    drafts.set("m1", "draft one");
    expect(drafts.get("m1")).toBe("draft one");
    expect(drafts.get("m2")).toBe("");
    drafts.set("m1", "");
    expect(drafts.get("m1")).toBe("");
  });

  it("[MSG-052] the topic select offers 'No topic', the owner's topics and a removed topic the message still has", () => {
    expect(topicOptions(["Job", "Freelance"], null)).toEqual(["Job", "Freelance"]);
    expect(topicOptions(["Job", "Freelance"], "job")).toEqual(["Job", "Freelance"]);
    expect(topicOptions(["Job"], "Event")).toEqual(["Job", "Event"]);
  });

  it("[MSG-057] no match reads 'No messages match “<q>”.'", () => {
    expect(noMatchText("100%")).toBe("No messages match “100%”.");
  });

  it("[MSG-058] an empty tab reads 'Nothing in New.' / 'Nothing in Done.'", () => {
    expect(emptyTabText("new")).toBe("Nothing in New.");
    expect(emptyTabText("done")).toBe("Nothing in Done.");
    expect(emptyTabText("all")).toBe("Nothing here yet.");
  });

  it("[MSG-063] retention offers 30, 90, 180 days, 1 year, 2 years and Never; only changed fields count as dirty", () => {
    expect(RETENTION_OPTIONS.map((o) => [o.value, o.label])).toEqual([
      ["30", "30 days"],
      ["90", "90 days"],
      ["180", "180 days"],
      ["365", "1 year"],
      ["730", "2 years"],
      ["never", "Never"],
    ]);
    expect(
      changedFields(
        { topics: ["Job"], quickReplies: [], retentionDays: 365 },
        { topics: ["Job"], quickReplies: ["Hi"], retentionDays: null },
      ),
    ).toEqual(["quickReplies", "retentionDays"]);
  });

  it("[MSG-064] a 400 from the settings PUT maps 'settings.<field>.<n>' to its field (first message wins)", () => {
    expect(
      settingsFieldErrors({
        "settings.bookCallUrl": "Enter a full https:// link",
        "settings.topics.2": "This topic is already listed",
        "settings.topics.3": "second",
        version: "ignored",
      }),
    ).toEqual({
      bookCallUrl: "Enter a full https:// link",
      topics: "This topic is already listed",
    });
  });
});
