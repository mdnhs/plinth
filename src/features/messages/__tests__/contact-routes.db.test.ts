import { HONEYPOT_FIELD } from "../schemas/messages";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { createContactCrypto } from "../lib/contact-crypto";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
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
    for (const table of ["messages", "contact_settings", "rate_limit"]) {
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
    it("[MSG-022] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const { getDb } = await import("@/server/db/client");
const { createApp } = await import("@/server/app");
const { contactSettings, messages, rateLimit: rateLimitTable } = await import("@/server/db/schema");
const { resetRateLimitCleanup } = await import("@/server/rate-limit/postgres");
const { resetPurgeThrottle } = await import("../server/purge");

const SITE = "https://site.example.test";
const crypto = createContactCrypto("contact-routes-db-secret-0123456789abcdef");

describe.skipIf(Boolean(notReady))(
  "public contact API on the test branch",
  { timeout: 60_000 },
  () => {
    const db = getDb();
    let clock = Date.parse("2026-12-10T12:00:00Z");
    const app = createApp({
      messages: { db: () => db, siteUrl: () => SITE, crypto, now: () => new Date(clock) },
    });

    const post = (body: unknown, ip: string) =>
      app.request(`${SITE}/api/contact`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: SITE, "x-forwarded-for": ip },
        body: JSON.stringify(body),
      });
    const submission = (n: number) => ({
      name: `Sample sender ${n}`,
      email: `sender.${n}@example.com`,
      body: `Message number ${n}`,
      source: "page",
      token: crypto.signContactToken(clock - 10_000),
    });
    const stored = async () => db.select().from(messages);

    beforeEach(async () => {
      await resetTestDb();
      resetRateLimitCleanup();
      resetPurgeThrottle();
      clock = Date.parse("2026-12-10T12:00:00Z");
    });

    afterAll(async () => {
      await (db.$client as Pool).end().catch(() => {});
    });

    it("[MSG-022] the sixth request from one client within an hour is refused with Retry-After", async () => {
      for (let n = 1; n <= 5; n++) {
        expect((await post(submission(n), "198.51.100.1")).status, `request ${n}`).toBe(201);
      }
      const sixth = await post(submission(6), "198.51.100.1");
      expect(sixth.status).toBe(429);
      expect(Number(sixth.headers.get("retry-after"))).toBeGreaterThan(0);
      expect((await stored()).map((m) => m.name).sort()).toEqual(
        [1, 2, 3, 4, 5].map((n) => `Sample sender ${n}`).sort(),
      );
      // Another client is not affected.
      expect((await post(submission(7), "198.51.100.2")).status).toBe(201);
    });

    it("[MSG-022] the 51st accepted submission site-wide within an hour is refused, whatever the client", async () => {
      for (let n = 1; n <= 50; n++) {
        const res = await post(submission(n), `198.51.100.${n}`);
        expect(res.status, `request ${n}`).toBe(201);
        // Honeypot-caught requests and requests without a token do not use up the site-wide budget.
        if (n % 10 === 0) {
          expect(
            (await post({ ...submission(n), [HONEYPOT_FIELD]: "bot" }, `198.51.101.${n}`)).status,
          ).toBe(201);
          const noToken: Record<string, unknown> = submission(n);
          delete noToken.token;
          expect((await post(noToken, `198.51.102.${n}`)).status).toBe(400);
        }
      }
      const res = await post(submission(51), "198.51.100.200");
      expect(res.status).toBe(429);
      expect(((await res.json()) as { error: { code: string } }).error.code).toBe("site_busy");
      expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
      expect(await stored()).toHaveLength(50);
    }, 180_000);

    it("[MSG-022] IPv6 addresses inside one /64 share one per-client budget", async () => {
      for (let n = 1; n <= 5; n++) {
        expect((await post(submission(n), `2001:db8:5:6::${n}`)).status, `request ${n}`).toBe(201);
      }
      expect((await post(submission(6), "2001:db8:5:6:aaaa:bbbb:cccc:dddd")).status).toBe(429);
      expect((await post(submission(7), "2001:db8:5:7::1")).status).toBe(201);
    });

    it("[MSG-024] a token is single-use: its replay is refused and stores nothing more", async () => {
      const first = submission(1);
      expect((await post(first, "198.51.100.10")).status).toBe(201);
      const replay = await post({ ...first, body: "A different body" }, "198.51.100.11");
      expect(replay.status).toBe(400);
      expect(((await replay.json()) as { error: { code: string } }).error.code).toBe(
        "verification_failed",
      );
      expect(await stored()).toHaveLength(1);
    });

    it("[MSG-012] the rate-limit table holds HMACs and the nonce, never the client address", async () => {
      const ip = "198.51.100.77";
      expect((await post(submission(1), ip)).status).toBe(201);
      const rows = await db.select().from(rateLimitTable);
      expect(rows.map((r) => r.name).sort()).toEqual(["contact", "contactGlobal", "contactNonce"]);
      const client = rows.find((r) => r.name === "contact")!;
      expect(client.key).toBe(crypto.hashClientKey(ip));
      expect(JSON.stringify(rows)).not.toContain(ip);
      expect(JSON.stringify(rows)).not.toContain("198.51.100");
      // The stored message holds only what the visitor typed.
      const [row] = await stored();
      expect(JSON.stringify(row)).not.toContain("198.51.100");
    });

    it("[MSG-023] a filled honeypot stores nothing on the database", async () => {
      const res = await post(
        { ...submission(1), [HONEYPOT_FIELD]: "https://spam.example" },
        "198.51.100.20",
      );
      expect(res.status).toBe(201);
      expect(await res.json()).toEqual({ ok: true });
      expect(await stored()).toHaveLength(0);
    });

    it("[MSG-025] a form switched off in the settings answers 409 and stores nothing", async () => {
      await db.insert(contactSettings).values({ id: 1, formEnabled: false, version: 1 });
      const res = await post(submission(1), "198.51.100.30");
      expect(res.status).toBe(409);
      expect(await stored()).toHaveLength(0);
    });

    it("[MSG-024] spam protection switched off in the settings accepts a submission without a token", async () => {
      await db.insert(contactSettings).values({ id: 1, spamProtection: false, version: 1 });
      const noToken: Record<string, unknown> = submission(1);
      delete noToken.token;
      expect((await post(noToken, "198.51.100.31")).status).toBe(201);
      expect(await stored()).toHaveLength(1);
    });

    it("[MSG-026] a duplicate within 10 minutes answers success and stores one row", async () => {
      const a = await post(submission(1), "198.51.100.40");
      clock += 60_000;
      const b = await post(submission(1), "198.51.100.40");
      expect(b.status).toBe(a.status);
      expect(await b.text()).toBe(await a.text());
      expect(await stored()).toHaveLength(1);
    });
  },
);
