import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { contactSettings, messages } from "@/server/db/schema";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

const revalidatedTags: string[] = [];
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
  },
  revalidatePath: () => {},
}));

const testUrl = process.env.TEST_DATABASE_URL;
// The service reads `getDb()`; on the test branch it is the test database (never `.env.local`).
vi.mock("@/server/db/client", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/server/db/client")>();
  let db: ReturnType<typeof actual.createDb> | undefined;
  return {
    ...actual,
    getDb: () => {
      db ??= actual.createDb(process.env.TEST_DATABASE_URL!);
      return db.db;
    },
  };
});

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    for (const table of ["messages", "contact_settings"]) {
      await probe.query(`select 1 from ${table} limit 1`);
    }
    return undefined;
  } catch {
    return "messages tables missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[MSG-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
const inbox = await import("../server/inbox");
const { purgeMessages, resetPurgeThrottle } = await import("../server/purge");

// A frozen clock: Thursday 2026-12-10 12:00 UTC.
const T0 = new Date("2026-12-10T12:00:00Z");
const at = (ms: number) => () => new Date(T0.getTime() + ms);
const MINUTE = 60_000;
const DAY = 86_400_000;

const input = (overrides: Record<string, unknown> = {}) => ({
  name: "Sample sender A",
  email: "sender.a@example.com",
  body: "A frontend role at your team",
  source: "section",
  ...overrides,
});

/** The message columns the table must hold, and nothing else (MSG-001, MSG-012, OD-247). */
const MESSAGE_COLUMNS = [
  "body",
  "created_at",
  "deleted_at",
  "done_at",
  "email",
  "id",
  "name",
  "read_at",
  "source",
  "status",
  "topic",
  "updated_at",
  "version",
];
const SETTINGS_COLUMNS = [
  "book_call_label",
  "book_call_url",
  "form_enabled",
  "id",
  "page_body",
  "page_body_text",
  "page_content_updated_at",
  "page_indexed",
  "page_intro",
  "page_meta_description",
  "page_meta_title",
  "page_title",
  "page_visible",
  "quick_replies",
  "reply_time_label",
  "retention_days",
  "spam_protection",
  "topics",
  "updated_at",
  "version",
];

describe.skipIf(Boolean(notReady))("messages data and service", { timeout: 120_000 }, () => {
  const db = getDb();

  beforeEach(async () => {
    await resetTestDb();
    resetPurgeThrottle();
    revalidatedTags.length = 0;
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  async function columns(table: string) {
    const result = await db.execute<{
      column_name: string;
      data_type: string;
      is_nullable: string;
      column_default: string | null;
    }>(
      sql`select column_name, data_type, is_nullable, column_default from information_schema.columns where table_schema = 'public' and table_name = ${table} order by column_name`,
    );
    return result.rows;
  }

  /** Inserts a message row directly (fixtures), newest last unless `createdAt` says otherwise. */
  async function insertRow(values: Partial<typeof messages.$inferInsert> = {}) {
    const [row] = await db
      .insert(messages)
      .values({
        name: "Sample sender",
        email: "sender@example.com",
        body: "Hello",
        source: "section",
        createdAt: T0,
        ...values,
      })
      .returning();
    return row!;
  }

  async function create(overrides: Record<string, unknown> = {}, now = at(0)) {
    const result = await inbox.createMessage(input(overrides), { now });
    if (!result.ok) throw new Error(`create failed: ${JSON.stringify(result.issues)}`);
    return result;
  }

  async function all() {
    return db.select().from(messages).orderBy(messages.createdAt);
  }

  it("[MSG-001] messages and contact_settings have their columns, checks and partial indexes", async () => {
    const messageCols = await columns("messages");
    expect(messageCols.map((c) => c.column_name)).toEqual(MESSAGE_COLUMNS);
    const byName = Object.fromEntries(messageCols.map((c) => [c.column_name, c]));
    expect(byName.id).toMatchObject({ data_type: "uuid", is_nullable: "NO" });
    expect(byName.topic).toMatchObject({ data_type: "text", is_nullable: "YES" });
    expect(byName.status?.column_default).toBe("'new'::text");
    expect(byName.version?.column_default).toBe("1");
    for (const name of ["read_at", "done_at", "deleted_at"]) {
      expect(byName[name]).toMatchObject({
        data_type: "timestamp with time zone",
        is_nullable: "YES",
      });
    }
    const settingsCols = await columns("contact_settings");
    expect(settingsCols.map((c) => c.column_name)).toEqual(SETTINGS_COLUMNS);
    const settingsBy = Object.fromEntries(settingsCols.map((c) => [c.column_name, c]));
    expect(settingsBy.retention_days).toMatchObject({ is_nullable: "YES", column_default: "365" });
    expect(settingsBy.topics?.data_type).toBe("jsonb");
    expect(settingsBy.page_body).toMatchObject({ data_type: "jsonb", is_nullable: "YES" });

    const checks = await db.execute<{ conname: string }>(
      sql`select conname from pg_constraint where contype = 'c' and conrelid in ('messages'::regclass, 'contact_settings'::regclass) order by conname`,
    );
    expect(checks.rows.map((r) => r.conname)).toEqual([
      "contact_settings_retention_days",
      "contact_settings_single_row",
      "messages_source",
      "messages_status",
    ]);
    const indexes = await db.execute<{ indexname: string; indexdef: string }>(
      sql`select indexname, indexdef from pg_indexes where tablename = 'messages' and indexname <> 'messages_pkey' order by indexname`,
    );
    expect(indexes.rows.map((r) => r.indexname)).toEqual([
      "messages_deleted_at_idx",
      "messages_status_created_idx",
    ]);
    expect(indexes.rows[0]!.indexdef).toMatch(/\(deleted_at\) WHERE \(deleted_at IS NOT NULL\)/u);
    expect(indexes.rows[1]!.indexdef).toMatch(
      /\(status, created_at DESC NULLS LAST, id\) WHERE \(deleted_at IS NULL\)/u,
    );

    // The checks hold.
    await expect(insertRow({ source: "admin" as never })).rejects.toThrow();
    await expect(insertRow({ status: "archived" as never })).rejects.toThrow();
    await expect(db.insert(contactSettings).values({ id: 2 })).rejects.toThrow();
    await expect(db.insert(contactSettings).values({ id: 1, retentionDays: 7 })).rejects.toThrow();
    await db.insert(contactSettings).values({ id: 1 });
    const [defaults] = await db.select().from(contactSettings);
    expect(defaults).toMatchObject({
      formEnabled: true,
      spamProtection: true,
      replyTimeLabel: "",
      bookCallLabel: "",
      bookCallUrl: null,
      topics: [],
      quickReplies: [],
      retentionDays: 365,
      pageVisible: true,
      pageTitle: "",
      pageIntro: "",
      pageBody: null,
      pageBodyText: "",
      pageMetaTitle: null,
      pageMetaDescription: null,
      pageIndexed: true,
      pageContentUpdatedAt: null,
      version: 0,
    });
  });

  it("[MSG-012] neither table has a column beyond the allow-list (no IP, user agent, referrer or cookie)", async () => {
    const names = [
      ...(await columns("messages")).map((c) => c.column_name),
      ...(await columns("contact_settings")).map((c) => c.column_name),
    ];
    expect(
      names.filter((n) => !MESSAGE_COLUMNS.includes(n) && !SETTINGS_COLUMNS.includes(n)),
    ).toEqual([]);
    expect(
      names.filter((n) =>
        /(^|_)(ip|ips|address|addr|agent|ua|referr?er|cookie|host|fingerprint)(_|$)/u.test(n),
      ),
    ).toEqual([]);
  });

  it("[MSG-003] a submission inserts one new, unread row and revalidates nothing", async () => {
    expect(await create()).toEqual({ ok: true, stored: true });
    const rows = await all();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      name: "Sample sender A",
      email: "sender.a@example.com",
      body: "A frontend role at your team",
      source: "section",
      topic: null,
      status: "new",
      readAt: null,
      doneAt: null,
      deletedAt: null,
      version: 1,
    });
    expect(rows[0]!.createdAt.toISOString()).toBe(T0.toISOString());
    expect(revalidatedTags).toEqual([]);
  });

  it("[MSG-003] an identical submission within 10 minutes stores nothing and still succeeds", async () => {
    await create();
    // Same email (any case) and the same normalised body.
    expect(
      await create(
        { email: "  SENDER.A@Example.com ", body: "A frontend role at your team\r\n" },
        at(9 * MINUTE),
      ),
    ).toEqual({ ok: true, stored: false });
    expect(await all()).toHaveLength(1);
    // Another body, or the same one after the window, is a new message.
    expect((await create({ body: "Another topic" }, at(MINUTE))).stored).toBe(true);
    expect((await create({}, at(10 * MINUTE + 1))).stored).toBe(true);
    expect(await all()).toHaveLength(3);
  });

  it("[MSG-003] two identical submissions racing each other store one row", async () => {
    const results = await Promise.all([create(), create(), create()]);
    expect(results.map((r) => r.stored).sort()).toEqual([false, false, true]);
    expect(await all()).toHaveLength(1);
  });

  it("[MSG-004] the stored values are the normalised ones", async () => {
    await create({
      name: "  Jose\u0301 ",
      email: "Jose@EXAMPLE.COM",
      body: "  Line one\r\nLine two\r\n\r\n\r\n\r\n\r\nLine three  ",
      source: "page",
    });
    const [row] = await all();
    expect(row).toMatchObject({
      name: "Jos\u00e9",
      email: "Jose@example.com",
      body: "Line one\nLine two\n\n\nLine three",
      source: "page",
    });
    const invalid = await inbox.createMessage(input({ name: "A\nB" }), { now: at(0) });
    expect(invalid).toMatchObject({ ok: false, code: "validation_failed" });
    expect(await all()).toHaveLength(1);
  });

  it("[MSG-005] the inbox lists undeleted rows newest first, each tab filtered, with whole-inbox counts", async () => {
    const a = await insertRow({ name: "A", createdAt: new Date(T0.getTime() - 3 * MINUTE) });
    const b = await insertRow({
      name: "B",
      status: "done",
      doneAt: T0,
      readAt: T0,
      createdAt: new Date(T0.getTime() - 2 * MINUTE),
    });
    const c = await insertRow({
      name: "C",
      readAt: T0,
      createdAt: new Date(T0.getTime() - MINUTE),
    });
    await insertRow({ name: "Deleted", deletedAt: T0 });
    const read = async (query: Record<string, unknown>) => {
      const result = await inbox.readInbox(query, { now: at(0) });
      if (!result.ok) throw new Error("read failed");
      return result.page;
    };
    const allTab = await read({ status: "all" });
    expect(allTab.items.map((i) => i.name)).toEqual(["C", "B", "A"]);
    expect(allTab.counts).toEqual({ new: 2, done: 1, all: 3, unread: 1 });
    expect(allTab.nextCursor).toBeNull();
    expect((await read({})).items.map((i) => i.id)).toEqual([c.id, a.id]);
    expect((await read({ status: "done" })).items.map((i) => i.id)).toEqual([b.id]);
    expect(allTab.items[2]).toEqual({
      id: a.id,
      name: "A",
      email: "sender@example.com",
      firstLine: "Hello",
      topic: null,
      status: "new",
      unread: true,
      createdAt: a.createdAt.toISOString(),
      version: 1,
    });
    const one = await inbox.readMessage(b.id);
    expect(one).toMatchObject({
      ok: true,
      message: { id: b.id, body: "Hello", source: "section", status: "done", unread: false },
    });
  });

  it("[MSG-005] keyset paging has no duplicate or gap across an insert, ties broken by id", async () => {
    // 120 rows, groups of three sharing one created_at (microseconds included) to exercise the id tie-break.
    const base = T0.getTime() - DAY;
    await db.insert(messages).values(
      Array.from({ length: 120 }, (_, i) => ({
        name: `Sender ${i}`,
        email: `s${i}@example.com`,
        body: `Body ${i}`,
        source: "section" as const,
        createdAt: new Date(base + Math.floor(i / 3) * 1000),
      })),
    );
    await db.execute(
      sql`update messages set created_at = created_at + interval '123 microseconds' where name like 'Sender 1%'`,
    );
    const expected = (
      await db
        .select({ id: messages.id })
        .from(messages)
        .orderBy(sql`created_at desc, id desc`)
    ).map((r) => r.id);
    const seen: string[] = [];
    let cursor: string | undefined;
    let pages = 0;
    do {
      const result = await inbox.readInbox({ status: "all", cursor }, { now: at(0) });
      if (!result.ok) throw new Error("read failed");
      expect(result.page.items.length).toBeLessThanOrEqual(50);
      seen.push(...result.page.items.map((i) => i.id));
      cursor = result.page.nextCursor ?? undefined;
      pages += 1;
      // A new message arrives between pages: it is newer than the cursor, so it never shifts the pages.
      if (pages === 1) await create({ body: "Arrived mid-paging" });
    } while (cursor);
    expect(pages).toBe(3);
    expect(seen).toEqual(expected);
    expect(new Set(seen).size).toBe(120);
    expect(await inbox.readInbox({ cursor: "not-a-cursor" })).toMatchObject({
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["cursor"] }],
    });
  });

  it("[MSG-005] search matches name, email, topic and body case-insensitively, with % _ and \\ literal", async () => {
    await insertRow({ name: "Percent", body: "100% sure about this" });
    await insertRow({ name: "Underscore", email: "first_last@example.com" });
    await insertRow({ name: "Backslash", body: "C:\\path" });
    await insertRow({ name: "Topic", topic: "Freelance" });
    await insertRow({ name: "Plain", body: "Nothing special 100 sure" });
    await insertRow({ name: "Gone", body: "100% sure", deletedAt: T0 });
    const names = async (q: string) => {
      const result = await inbox.readInbox({ status: "all", q }, { now: at(0) });
      if (!result.ok) throw new Error("read failed");
      return result.page.items.map((i) => i.name).sort();
    };
    expect(await names("%")).toEqual(["Percent"]);
    expect(await names("100%")).toEqual(["Percent"]);
    expect(await names("_")).toEqual(["Underscore"]);
    expect(await names("\\")).toEqual(["Backslash"]);
    expect(await names("FREELANCE")).toEqual(["Topic"]);
    expect(await names("percent")).toEqual(["Percent"]);
    expect(await names("FIRST_last@")).toEqual(["Underscore"]);
    expect(await names("'; drop table messages; --")).toEqual([]);
    // The counts are the whole inbox's, not the search's.
    const result = await inbox.readInbox({ status: "all", q: "%" }, { now: at(0) });
    expect(result.ok && result.page.counts).toEqual({ new: 5, done: 0, all: 5, unread: 5 });
  });

  it("[MSG-006] read, done, new and topic writes check and bump the version", async () => {
    await db.insert(contactSettings).values({ id: 1, topics: ["Job", "Freelance"] });
    const row = await insertRow();
    const later = at(5 * MINUTE);
    const read = await inbox.updateMessage(row.id, { read: true }, 1, { now: later });
    expect(read).toMatchObject({ ok: true, message: { unread: false, version: 2 } });
    expect(read.ok && read.message.readAt).toBe(later().toISOString());
    const unread = await inbox.updateMessage(row.id, { read: false }, 2, { now: later });
    expect(unread).toMatchObject({ ok: true, message: { unread: true, readAt: null, version: 3 } });
    // Done also marks it read.
    const done = await inbox.updateMessage(row.id, { status: "done" }, 3, { now: later });
    expect(done).toMatchObject({
      ok: true,
      message: { status: "done", doneAt: later().toISOString(), readAt: later().toISOString() },
    });
    const back = await inbox.updateMessage(row.id, { status: "new" }, 4, { now: later });
    expect(back).toMatchObject({
      ok: true,
      message: { status: "new", doneAt: null, unread: false, version: 5 },
    });
    // A topic is one of the settings topics (stored as the settings spell it) or null.
    expect(await inbox.updateMessage(row.id, { topic: "job" }, 5)).toMatchObject({
      ok: true,
      message: { topic: "Job", version: 6 },
    });
    expect(await inbox.updateMessage(row.id, { topic: "Event" }, 6)).toMatchObject({
      ok: false,
      code: "validation_failed",
      issues: [{ path: ["topic"] }],
    });
    // A topic removed from the settings stays on the message until changed.
    await db.update(contactSettings).set({ topics: ["Freelance"] });
    expect(await inbox.updateMessage(row.id, { read: true }, 6)).toMatchObject({
      ok: true,
      message: { topic: "Job" },
    });
    expect(await inbox.updateMessage(row.id, { topic: "Job" }, 7)).toMatchObject({ ok: true });
    expect(await inbox.updateMessage(row.id, { topic: null }, 8)).toMatchObject({
      ok: true,
      message: { topic: null, version: 9 },
    });
  });

  it("[MSG-006] a stale version is a 409 that writes nothing; unknown and deleted ids are not found", async () => {
    const row = await insertRow();
    await inbox.updateMessage(row.id, { read: true }, 1);
    const [before] = await db.select().from(messages).where(eq(messages.id, row.id));
    expect(await inbox.updateMessage(row.id, { status: "done" }, 1)).toEqual({
      ok: false,
      code: "version_conflict",
    });
    const [after] = await db.select().from(messages).where(eq(messages.id, row.id));
    expect(after).toEqual(before);
    expect(
      await inbox.updateMessage("00000000-0000-4000-8000-000000000000", { read: true }, 1),
    ).toEqual({ ok: false, code: "not_found" });
    expect(await inbox.updateMessage("not-a-uuid", { read: true }, 1)).toEqual({
      ok: false,
      code: "not_found",
    });
    const gone = await insertRow({ deletedAt: T0 });
    expect(await inbox.updateMessage(gone.id, { read: true }, 1)).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("[MSG-006] Mark all as read marks every unread, undeleted message in one go and is idempotent", async () => {
    await insertRow({ name: "A" });
    await insertRow({ name: "B" });
    await insertRow({ name: "C", readAt: T0 });
    const deleted = await insertRow({ name: "D", deletedAt: T0 });
    expect(await inbox.markAllRead({ now: at(MINUTE) })).toMatchObject({ ok: true, count: 2 });
    expect(await inbox.markAllRead({ now: at(MINUTE) })).toMatchObject({ ok: true, count: 0 });
    expect(await inbox.readUnreadCount()).toBe(0);
    const [d] = await db.select().from(messages).where(eq(messages.id, deleted.id));
    expect(d!.readAt).toBeNull();
  });

  it("[MSG-006] Mark all as read bumps each changed version and returns the new id and version pairs", async () => {
    const a = await insertRow({ name: "A" });
    const b = await insertRow({ name: "B", createdAt: new Date(T0.getTime() + MINUTE) });
    const read = await insertRow({ name: "C", readAt: T0 });
    const result = await inbox.markAllRead({ now: at(2 * MINUTE) });
    expect(result.ok && result.count).toBe(2);
    expect(result.ok && [...result.updated].sort((x, y) => x.id.localeCompare(y.id))).toEqual(
      [
        { id: a.id, version: 2 },
        { id: b.id, version: 2 },
      ].sort((x, y) => x.id.localeCompare(y.id)),
    );
    const rows = await all();
    expect(rows.find((r) => r.id === read.id)!.version).toBe(1);
    // An open detail holding the old version is refused (409), so it reloads.
    expect(await inbox.updateMessage(a.id, { status: "done" }, 1)).toEqual({
      ok: false,
      code: "version_conflict",
    });
    expect(await inbox.markAllRead({ now: at(3 * MINUTE) })).toEqual({
      ok: true,
      count: 0,
      updated: [],
    });
  });

  it("[MSG-007] a delete exactly 10 minutes old is still restored (the window includes its end)", async () => {
    const row = await insertRow();
    await inbox.deleteMessage(row.id, 1, { now: at(0) });
    // The purge at that same instant keeps it too.
    expect(await purgeMessages(new Date(T0.getTime() + 10 * MINUTE))).toMatchObject({ deleted: 0 });
    expect(await inbox.restoreMessage(row.id, { now: at(10 * MINUTE) })).toMatchObject({
      ok: true,
      message: { id: row.id },
    });
  });

  it("[MSG-007] retention never purges a Done message that is still unread", async () => {
    await db.insert(contactSettings).values({ id: 1, retentionDays: 30 });
    const old = new Date(T0.getTime() - 400 * DAY);
    await insertRow({ name: "done unread", status: "done", doneAt: old, readAt: null });
    await insertRow({ name: "done read", status: "done", doneAt: old, readAt: old });
    expect(await purgeMessages(T0)).toEqual({ deleted: 0, expired: 1 });
    expect((await all()).map((r) => r.name)).toEqual(["done unread"]);
  });

  it("[MSG-007] a deleted message leaves every read and count at once and restores within 10 minutes", async () => {
    const keep = await insertRow({ name: "Keep", createdAt: new Date(T0.getTime() - MINUTE) });
    const row = await insertRow({ name: "Gone" });
    expect(await inbox.deleteMessage(row.id, 2)).toEqual({ ok: false, code: "version_conflict" });
    expect(await inbox.deleteMessage(row.id, 1, { now: at(0) })).toEqual({ ok: true });
    expect(await inbox.deleteMessage(row.id, 2)).toEqual({ ok: false, code: "not_found" });
    const page = await inbox.readInbox({ status: "all" }, { now: at(0) });
    expect(page.ok && page.page.items.map((i) => i.id)).toEqual([keep.id]);
    expect(page.ok && page.page.counts).toEqual({ new: 1, done: 0, all: 1, unread: 1 });
    expect(await inbox.readMessage(row.id)).toEqual({ ok: false, code: "not_found" });
    expect(await inbox.readUnreadCount()).toBe(1);
    expect((await inbox.readNewestUnread())?.id).toBe(keep.id);
    expect((await inbox.readRecentMessages(5)).map((m) => m.id)).toEqual([keep.id]);

    const restored = await inbox.restoreMessage(row.id, { now: at(10 * MINUTE - 1) });
    expect(restored).toMatchObject({ ok: true, message: { id: row.id, version: 3 } });
    expect((await inbox.readNewestUnread())?.id).toBe(row.id);
    // Idempotent: restoring a message that is not deleted changes nothing.
    expect(await inbox.restoreMessage(row.id, { now: at(MINUTE) })).toMatchObject({
      ok: true,
      message: { version: 3 },
    });
  });

  it("[MSG-007] a delete older than 10 minutes cannot be restored", async () => {
    const row = await insertRow();
    await inbox.deleteMessage(row.id, 1, { now: at(0) });
    expect(await inbox.restoreMessage(row.id, { now: at(10 * MINUTE + 1) })).toEqual({
      ok: false,
      code: "restore_expired",
    });
    expect(await inbox.restoreMessage("00000000-0000-4000-8000-000000000000")).toEqual({
      ok: false,
      code: "not_found",
    });
  });

  it("[MSG-007] the purge removes old deletions and Done messages past retention, never New ones", async () => {
    await db.insert(contactSettings).values({ id: 1, retentionDays: 30 });
    await insertRow({ name: "deleted long ago", deletedAt: new Date(T0.getTime() - 11 * MINUTE) });
    await insertRow({ name: "deleted just now", deletedAt: new Date(T0.getTime() - 9 * MINUTE) });
    await insertRow({
      name: "done long ago",
      status: "done",
      doneAt: new Date(T0.getTime() - 31 * DAY),
      readAt: new Date(T0.getTime() - 31 * DAY),
      createdAt: new Date(T0.getTime() - 400 * DAY),
    });
    await insertRow({
      name: "done recently",
      status: "done",
      doneAt: new Date(T0.getTime() - 29 * DAY),
    });
    await insertRow({ name: "new and old", createdAt: new Date(T0.getTime() - 900 * DAY) });
    expect(await purgeMessages(T0)).toEqual({ deleted: 1, expired: 1 });
    expect((await all()).map((r) => r.name).sort()).toEqual([
      "deleted just now",
      "done recently",
      "new and old",
    ]);
    // Retention off ("Never"): Done messages stay.
    await db.update(contactSettings).set({ retentionDays: null });
    expect(await purgeMessages(new Date(T0.getTime() + 1000 * DAY))).toEqual({
      deleted: 1,
      expired: 0,
    });
    expect((await all()).map((r) => r.name).sort()).toEqual(["done recently", "new and old"]);
  });

  it("[MSG-007] the inbox read and a submission purge at most once per 10 minutes, and a failing purge fails neither", async () => {
    await insertRow({ name: "expired", deletedAt: new Date(T0.getTime() - 11 * MINUTE) });
    await inbox.readInbox({}, { now: at(0) });
    expect(await all()).toHaveLength(0);
    // Within 10 minutes no second purge runs.
    await insertRow({ name: "expired 2", deletedAt: new Date(T0.getTime() - 11 * MINUTE) });
    await create({}, at(MINUTE));
    expect((await all()).map((r) => r.name).sort()).toEqual(["Sample sender A", "expired 2"]);

    // A database whose deletes fail: the purge fails, the read and the submission still answer.
    resetPurgeThrottle();
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = new Proxy(db, {
      get(target, prop) {
        if (prop === "delete") {
          return () => {
            throw Object.assign(new Error("permission denied"), { code: "42501" });
          };
        }
        const value = Reflect.get(target, prop);
        return typeof value === "function" ? value.bind(target) : value;
      },
    });
    const read = await inbox.readInbox({ status: "all" }, { db: failing, now: at(20 * MINUTE) });
    expect(read.ok).toBe(true);
    resetPurgeThrottle();
    expect(
      await inbox.createMessage(input({ body: "Still stored" }), {
        db: failing,
        now: at(21 * MINUTE),
      }),
    ).toEqual({
      ok: true,
      stored: true,
    });
    expect(error).toHaveBeenCalledWith("messages purge skipped (42501)");
    error.mockRestore();
    expect(await all()).toHaveLength(3);
  });
});
