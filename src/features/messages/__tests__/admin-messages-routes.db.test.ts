import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { cookiesFrom, createTestOwner, signInTestOwner } from "@/features/auth/testing";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { createContactCrypto } from "../lib/contact-crypto";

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
// Anything that falls back to `getDb()` reaches the test database, never `.env.local`.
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
    it("[MSG-030] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
const { createApp } = await import("@/server/app");
const { messages, contactSettings } = await import("@/server/db/schema");
const { resetPurgeThrottle } = await import("../server/purge");

const BASE = "http://localhost:3000";
const UNKNOWN_ID = "00000000-0000-4000-8000-00000000ffff";
const MINUTE = 60_000;

type Message = {
  id: string;
  name: string;
  body: string;
  version: number;
  unread: boolean;
  status: string;
  topic: string | null;
  readAt: string | null;
};

describe.skipIf(Boolean(notReady))(
  "admin messages API on the test branch",
  { timeout: 60_000 },
  () => {
    const db = getDb();
    const auth = createAuth({
      db,
      secret: randomBytes(32).toString("hex"),
      baseURL: BASE,
      trustedOrigins: [BASE],
      production: false,
    });
    let clock = Date.parse("2026-12-10T12:00:00Z");
    const crypto = createContactCrypto("admin-messages-db-secret-0123456789abcdef");
    const app = createApp({
      auth: () => auth,
      messages: { db: () => db, siteUrl: () => BASE, crypto, now: () => new Date(clock) },
    });

    let headers: Record<string, string>;
    let owner: Awaited<ReturnType<typeof createTestOwner>>;
    const call = (method: string, path: string, body?: unknown, extra = headers) =>
      app.request(`${BASE}/api${path}`, {
        method,
        headers: extra,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    const errorCode = async (res: Response) =>
      ((await res.json()) as { error: { code: string } }).error.code;

    async function insert(values: Partial<typeof messages.$inferInsert> = {}): Promise<Message> {
      const [row] = await db
        .insert(messages)
        .values({
          name: "Sample sender A",
          email: "sender.a@example.com",
          body: "A frontend role at your team",
          source: "section",
          createdAt: new Date(clock - MINUTE),
          ...values,
        })
        .returning();
      const res = await call("GET", `/admin/messages/${row!.id}`);
      return ((await res.json()) as { message: Message }).message;
    }

    beforeEach(async () => {
      await resetTestDb();
      resetPurgeThrottle();
      revalidatedTags.length = 0;
      clock = Date.parse("2026-12-10T12:00:00Z");
      owner = await createTestOwner(auth);
      headers = {
        Cookie: await signInTestOwner(auth, owner),
        Origin: BASE,
        "Content-Type": "application/json",
      };
    });

    afterAll(async () => {
      await (db.$client as Pool).end().catch(() => {});
    });

    it("[MSG-030] a session that has not passed the second factor answers 401 on every admin route", async () => {
      const message = await insert();
      const half = await auth.api.signInEmail({
        body: { email: owner.email, password: owner.password },
        returnHeaders: true,
      });
      expect(half.response).toMatchObject({ twoFactorRedirect: true });
      const pending = {
        Cookie: cookiesFrom(half.headers),
        Origin: BASE,
        "Content-Type": "application/json",
      };
      for (const [method, path, body] of [
        ["GET", "/admin/messages"],
        ["POST", "/admin/messages/read-all"],
        ["GET", `/admin/messages/${message.id}`],
        ["PATCH", `/admin/messages/${message.id}`, { read: true, version: message.version }],
        ["DELETE", `/admin/messages/${message.id}`, { version: message.version }],
        ["POST", `/admin/messages/${message.id}/restore`],
        ["GET", "/admin/contact-settings"],
        ["PUT", "/admin/contact-settings", { settings: { formEnabled: false }, version: 0 }],
      ] as const) {
        const res = await call(method, path, body, pending);
        expect(res.status, `${method} ${path}`).toBe(401);
        expect(await errorCode(res)).toBe("unauthorized");
      }
      const [row] = await db.select().from(messages);
      expect(row).toMatchObject({ readAt: null, deletedAt: null, version: 1 });
    });

    it("[MSG-030] the owner lists the inbox with counts and filters, and GET /:id never marks a message read", async () => {
      const a = await insert({ name: "Sample sender A" });
      await insert({
        name: "Sample sender B",
        readAt: new Date(clock),
        status: "done",
        doneAt: new Date(clock),
        createdAt: new Date(clock),
      });
      const list = await call("GET", "/admin/messages?status=all&q=sender");
      expect(list.status).toBe(200);
      expect(list.headers.get("cache-control")).toBe("private, no-store");
      const page = (await list.json()) as {
        items: Message[];
        counts: Record<string, number>;
        nextCursor: string | null;
      };
      expect(page.items.map((m) => m.name)).toEqual(["Sample sender B", "Sample sender A"]);
      expect(page.counts).toEqual({ new: 1, done: 1, all: 2, unread: 1 });
      expect(page.nextCursor).toBeNull();
      const done = (await (await call("GET", "/admin/messages?status=done")).json()) as {
        items: Message[];
      };
      expect(done.items.map((m) => m.name)).toEqual(["Sample sender B"]);

      for (let i = 0; i < 3; i++) {
        const one = await call("GET", `/admin/messages/${a.id}`);
        expect(one.status).toBe(200);
        expect(((await one.json()) as { message: Message }).message).toMatchObject({
          unread: true,
          readAt: null,
          version: 1,
        });
      }
    });

    it("[MSG-030] PATCH and DELETE check the version: a stale one answers 409 and writes nothing", async () => {
      const m = await insert();
      const read = await call("PATCH", `/admin/messages/${m.id}`, { read: true, version: 1 });
      expect(read.status).toBe(200);
      const updated = ((await read.json()) as { message: Message }).message;
      expect(updated).toMatchObject({ unread: false, version: 2 });

      const stalePatch = await call("PATCH", `/admin/messages/${m.id}`, {
        status: "done",
        version: 1,
      });
      expect(stalePatch.status).toBe(409);
      expect(await errorCode(stalePatch)).toBe("version_conflict");
      const staleDelete = await call("DELETE", `/admin/messages/${m.id}`, { version: 1 });
      expect(staleDelete.status).toBe(409);
      const [row] = await db.select().from(messages).where(eq(messages.id, m.id));
      expect(row).toMatchObject({ status: "new", deletedAt: null, version: 2 });

      const done = await call("PATCH", `/admin/messages/${m.id}`, { status: "done", version: 2 });
      expect(((await done.json()) as { message: Message }).message).toMatchObject({
        status: "done",
        version: 3,
      });
      const deleted = await call("DELETE", `/admin/messages/${m.id}`, { version: 3 });
      expect(deleted.status).toBe(200);
      expect(await deleted.json()).toEqual({ ok: true });
    });

    it("[MSG-030] a topic must be one of the settings topics (400 at topic)", async () => {
      await db.insert(contactSettings).values({ id: 1, topics: ["Job", "Freelance"], version: 1 });
      const m = await insert();
      const ok = await call("PATCH", `/admin/messages/${m.id}`, { topic: "Job", version: 1 });
      expect(((await ok.json()) as { message: Message }).message.topic).toBe("Job");
      const bad = await call("PATCH", `/admin/messages/${m.id}`, { topic: "Spam", version: 2 });
      expect(bad.status).toBe(400);
      expect(
        ((await bad.json()) as { error: { issues: { path: string[] }[] } }).error.issues.map((i) =>
          i.path.join("."),
        ),
      ).toEqual(["topic"]);
    });

    it("[MSG-030] unknown and deleted ids answer 404 not_found on every id route", async () => {
      const m = await insert();
      await call("DELETE", `/admin/messages/${m.id}`, { version: 1 });
      for (const id of [UNKNOWN_ID, m.id]) {
        for (const [method, path, body] of [
          ["GET", `/admin/messages/${id}`],
          ["PATCH", `/admin/messages/${id}`, { read: true, version: 2 }],
          ["DELETE", `/admin/messages/${id}`, { version: 2 }],
        ] as const) {
          const res = await call(method, path, body);
          expect(res.status, `${method} ${id}`).toBe(404);
          expect(await errorCode(res)).toBe("not_found");
        }
      }
      const restoreUnknown = await call("POST", `/admin/messages/${UNKNOWN_ID}/restore`);
      expect(restoreUnknown.status).toBe(404);
    });

    it("[MSG-091] a deleted message's GET answers byte for byte what an unknown id answers", async () => {
      const m = await insert();
      await call("DELETE", `/admin/messages/${m.id}`, { version: 1 });
      const same = { ...headers, "x-request-id": "request-id-fixed-0001" };
      const deleted = await call("GET", `/admin/messages/${m.id}`, undefined, same);
      const unknown = await call("GET", `/admin/messages/${UNKNOWN_ID}`, undefined, same);
      expect(deleted.status).toBe(404);
      expect(unknown.status).toBe(404);
      expect(await deleted.text()).toBe(await unknown.text());
    });

    it("[MSG-030] restore brings a message back within 10 minutes; later it is the same 404 as an unknown id", async () => {
      const m = await insert();
      await call("DELETE", `/admin/messages/${m.id}`, { version: 1 });
      clock += 10 * MINUTE;
      const restored = await call("POST", `/admin/messages/${m.id}/restore`);
      expect(restored.status).toBe(200);
      expect(((await restored.json()) as { message: Message }).message).toMatchObject({
        id: m.id,
        version: 3,
      });
      // Idempotent.
      expect((await call("POST", `/admin/messages/${m.id}/restore`)).status).toBe(200);

      await call("DELETE", `/admin/messages/${m.id}`, { version: 3 });
      clock += 10 * MINUTE + 1;
      const same = { ...headers, "x-request-id": "request-id-fixed-0002" };
      const expired = await call("POST", `/admin/messages/${m.id}/restore`, undefined, same);
      const unknown = await call("POST", `/admin/messages/${UNKNOWN_ID}/restore`, undefined, same);
      expect(expired.status).toBe(404);
      expect(await expired.text()).toBe(await unknown.text());
    });

    it("[MSG-030] read-all answers the count and each new version, and is idempotent", async () => {
      const a = await insert({ name: "A" });
      const b = await insert({ name: "B" });
      await insert({ name: "C", readAt: new Date(clock) });
      const res = await call("POST", "/admin/messages/read-all");
      expect(res.status).toBe(200);
      const body = (await res.json()) as {
        count: number;
        updated: { id: string; version: number }[];
      };
      expect(body.count).toBe(2);
      expect(body.updated.sort((x, y) => x.id.localeCompare(y.id))).toEqual(
        [
          { id: a.id, version: 2 },
          { id: b.id, version: 2 },
        ].sort((x, y) => x.id.localeCompare(y.id)),
      );
      expect(await (await call("POST", "/admin/messages/read-all")).json()).toEqual({
        count: 0,
        updated: [],
      });
    });

    it("[MSG-030] contact settings: GET answers every setting with its version, PUT saves a card and refuses a stale version", async () => {
      const first = await call("GET", "/admin/contact-settings");
      expect(first.status).toBe(200);
      expect(first.headers.get("cache-control")).toBe("private, no-store");
      const initial = ((await first.json()) as { settings: Record<string, unknown> }).settings;
      expect(initial).toMatchObject({ version: 0, formEnabled: true, retentionDays: 365 });

      const saved = await call("PUT", "/admin/contact-settings", {
        settings: { replyTimeLabel: "Usually replies within 24 hours", topics: ["Job"] },
        version: 0,
      });
      expect(saved.status).toBe(200);
      expect(
        ((await saved.json()) as { settings: Record<string, unknown> }).settings,
      ).toMatchObject({
        version: 1,
        replyTimeLabel: "Usually replies within 24 hours",
        topics: ["Job"],
      });
      expect(revalidatedTags).toContain("contact");

      const stale = await call("PUT", "/admin/contact-settings", {
        settings: { formEnabled: false },
        version: 0,
      });
      expect(stale.status).toBe(409);
      expect(await errorCode(stale)).toBe("version_conflict");
      const label = await call("PUT", "/admin/contact-settings", {
        settings: { bookCallLabel: "Book a call" },
        version: 1,
      });
      expect(label.status).toBe(400);
      const [row] = await db.select().from(contactSettings);
      expect(row).toMatchObject({ formEnabled: true, bookCallLabel: "", version: 1 });
    });

    it("[MSG-008] the settings route saves the patch it validated without parsing it a second time", async () => {
      const { contactSettingsPatchSchema } = await import("../schemas/contact-settings");
      const parse = vi.spyOn(contactSettingsPatchSchema, "safeParse");
      const saved = await call("PUT", "/admin/contact-settings", {
        settings: {
          pageTitle: "Let’s talk",
          pageBody: {
            type: "doc",
            content: [{ type: "paragraph", content: [{ type: "text", text: "Good to know" }] }],
          },
        },
        version: 0,
      });
      expect(saved.status).toBe(200);
      expect(parse).not.toHaveBeenCalled();
      parse.mockRestore();
      const [row] = await db.select().from(contactSettings);
      expect(row).toMatchObject({
        pageTitle: "Let’s talk",
        pageBodyText: "Good to know",
        version: 1,
      });
    });

    it("[MSG-031] a body with <script> round-trips through the API as the same plain string", async () => {
      const payload = '<script>alert("x")</script>\n<b>bold</b> & <img src=x onerror=alert(1)>';
      const res = await app.request(`${BASE}/api/contact`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: BASE,
          "x-forwarded-for": "198.51.100.90",
        },
        body: JSON.stringify({
          name: "<b>Sample sender</b>",
          email: "sender.a@example.com",
          body: payload,
          source: "page",
          token: crypto.signContactToken(clock - 10_000),
        }),
      });
      expect(res.status).toBe(201);
      const list = (await (await call("GET", "/admin/messages")).json()) as { items: Message[] };
      const one = await call("GET", `/admin/messages/${list.items[0]!.id}`);
      expect(one.headers.get("content-type")).toMatch(/^application\/json/u);
      const message = ((await one.json()) as { message: Message }).message;
      expect(message.body).toBe(payload);
      expect(message.name).toBe("<b>Sample sender</b>");
    });
  },
);
