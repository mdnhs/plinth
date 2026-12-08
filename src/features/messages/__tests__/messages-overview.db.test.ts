import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const testUrl = process.env.TEST_DATABASE_URL;
// The default reads use `getDb()`; on the test branch it is the test database (never `.env.local`).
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
    await probe.query("select 1 from messages limit 1");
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
    it("[MSG-085] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
const { messages } = await import("@/server/db/schema");
const inbox = await import("../server/inbox");
const { messagesOverviewSource } = await import("../server/overview");
const { registerMessagesHooks } = await import("../server/registrations");
const { readAdminNavCounts } = await import("@/features/admin-shell");

const NOW = new Date("2026-12-10T12:00:00Z");
const HOUR = 60 * 60_000;

describe.skipIf(Boolean(notReady))("messages Overview on real rows", { timeout: 60_000 }, () => {
  const db = getDb();
  const source = () => messagesOverviewSource({ now: () => NOW });

  async function insert(
    name: string,
    hoursAgo: number,
    values: Partial<typeof messages.$inferInsert> = {},
  ) {
    const [row] = await db
      .insert(messages)
      .values({
        name,
        email: "sender@example.com",
        body: `Hello from ${name}`,
        source: "section",
        createdAt: new Date(NOW.getTime() - hoursAgo * HOUR),
        ...values,
      })
      .returning();
    return row!;
  }

  beforeEach(async () => {
    await resetTestDb();
  });

  afterAll(async () => {
    await (db.$client as Pool).end().catch(() => {});
  });

  it("[MSG-085] stats, attention and activity come from real rows, and a deleted message leaves all three at once", async () => {
    await insert("Sample sender D", 30, { readAt: NOW });
    await insert("Sample sender C", 20);
    const newest = await insert("Sample sender B", 1);
    for (let i = 0; i < 4; i++) await insert(`Older ${i}`, 100 + i, { readAt: NOW });

    expect(await source().stats!()).toEqual({ unreadMessages: 2 });
    const [row] = await source().attention!();
    expect(row).toMatchObject({
      title: "2 unread messages",
      detailName: "Sample sender B",
      detail: "Hello from Sample sender B",
      href: `/admin/messages?id=${newest.id}`,
    });
    expect((await source().activity!()).map((a) => a.actor)).toEqual([
      "Sample sender B",
      "Sample sender C",
      "Sample sender D",
      "Older 0",
      "Older 1",
    ]);

    expect(await inbox.deleteMessage(newest.id, 1, { now: () => NOW })).toEqual({ ok: true });
    expect(await source().stats!()).toEqual({ unreadMessages: 1 });
    const [after] = await source().attention!();
    expect(after).toMatchObject({
      title: "1 unread message",
      detailName: "Sample sender C",
      detail: "Hello from Sample sender C",
    });
    expect((await source().activity!()).map((a) => a.actor)).not.toContain("Sample sender B");
  });

  it("[MSG-059] the nav count reads the real unread count and disappears at zero", async () => {
    registerMessagesHooks();
    const m = await insert("Sample sender A", 1);
    await insert("Sample sender B", 2);
    expect((await readAdminNavCounts())["/admin/messages"]).toEqual({
      count: 2,
      variant: "unread",
    });
    await inbox.markAllRead({ now: () => NOW });
    expect((await readAdminNavCounts())["/admin/messages"]).toBeUndefined();
    expect(m.id).toBeTruthy();
  });
});
