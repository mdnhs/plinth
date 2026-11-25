import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { createTestOwner, listAdminRoutes, signInTestOwner } from "@/features/auth/testing";
import { createDb } from "@/server/db/client";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { StorageNotConfiguredError } from "@/server/errors";
import { budgets } from "@/server/rate-limit/budgets";
import { rateLimit } from "@/server/rate-limit/postgres";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));
const { createApp } = await import("@/server/app");
const { createFakeStorage } = await import("../server/fake-driver");

const testUrl = process.env.TEST_DATABASE_URL;
async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query(`select 1 from "user" limit 1`);
    await probe.query("select 1 from rate_limit limit 1");
    return undefined;
  } catch {
    return "the tables are missing (migration not applied)";
  } finally {
    await probe.end().catch(() => {});
  }
}
const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}. Run \`pnpm db:migrate:test\`.`;
  if (process.env.CI) {
    it("[MED-004] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else console.warn(`[skipped] ${message}`);
}

const BASE = "http://localhost:3000";
const SECRET = "SUPER-secret-access-key-0123456789abcdef";

describe.skipIf(Boolean(notReady))("storage routes on the test database", { timeout: 30_000 }, () => {
  const { db, pool } = createDb(testUrl as string);
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: BASE,
    trustedOrigins: [BASE],
    production: false,
  });
  const logs: string[] = [];
  for (const m of ["log", "info", "warn", "error"] as const)
    vi.spyOn(console, m).mockImplementation((...a) => void logs.push(a.map(String).join(" ")));

  let fake = createFakeStorage();
  let getStorage: () => Promise<ReturnType<typeof createFakeStorage>> = async () => fake;
  let limit = 3;
  const app = createApp({
    auth: () => auth,
    storage: {
      getStorage: () => getStorage(),
      rateLimit: (id) => rateLimit("upload", id, { ...budgets.upload, limit }, { db }),
      siteUrl: () => "https://plinth.example.com",
    },
  });

  let ip = 0;
  const request = (path: string, init: { method?: string; cookie?: string; body?: unknown } = {}) => {
    const headers: Record<string, string> = {
      "x-forwarded-for": `10.8.0.${(ip = (ip + 1) % 250)}`,
      origin: BASE,
      "content-type": "application/json",
    };
    if (init.cookie) headers.cookie = init.cookie;
    return app.request(path, {
      method: init.method ?? "GET",
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  };

  let cookie = "";
  beforeEach(async () => {
    await resetTestDb();
    fake = createFakeStorage();
    getStorage = async () => fake;
    limit = 3;
    logs.length = 0;
    cookie = await signInTestOwner(auth, await createTestOwner(auth));
  });
  afterAll(async () => {
    await pool.end();
  });

  it("[MED-004] every storage route is owner-only and listed as guarded", async () => {
    for (const [method, path] of [
      ["POST", "/api/admin/storage/test"],
      ["POST", "/api/admin/storage/presign"],
      ["GET", "/api/admin/storage/cors-rule"],
    ] as const)
      expect((await request(path, { method, body: method === "POST" ? {} : undefined })).status).toBe(401);
    const routes = listAdminRoutes(app).filter((r) => r.path.startsWith("/api/admin/storage"));
    expect(routes).toHaveLength(3);
    expect(routes.every((r) => r.guarded)).toBe(true);
  });

  it("[MED-004] POST /test returns the driver result", async () => {
    let res = await request("/api/admin/storage/test", { method: "POST", cookie });
    expect(await res.json()).toEqual({ ok: true });
    fake = createFakeStorage({ testResult: { ok: false, reason: "bucket_not_found" } });
    res = await request("/api/admin/storage/test", { method: "POST", cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: false, reason: "bucket_not_found" });
  });

  it("[MED-004] POST /presign returns a server generated key, url and headers", async () => {
    const res = await request("/api/admin/storage/presign", {
      method: "POST",
      cookie,
      body: { contentType: "image/png", size: 2048 },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.key).toMatch(/^uploads\/\d{4}\/[0-9a-f-]{36}\.png$/);
    expect(body.url).toContain(body.key);
    expect(body.headers).toEqual({ "Content-Type": "image/png" });
    expect(fake.presigned).toEqual([{ key: body.key, contentType: "image/png", maxBytes: 2048 }]);
  });

  it("[MED-004] POST /presign rejects svg, oversize, bad size and a client supplied key", async () => {
    for (const body of [
      { contentType: "image/svg+xml", size: 10 },
      { contentType: "image/png", size: 10 * 1024 * 1024 + 1 },
      { contentType: "image/png", size: 0 },
      { contentType: "image/png", size: 10, key: "uploads/evil.png" },
    ]) {
      const res = await request("/api/admin/storage/presign", { method: "POST", cookie, body });
      expect(res.status, JSON.stringify(body)).toBe(400);
      expect((await res.json()).error.code).toBe("validation_failed");
    }
    expect(fake.presigned).toHaveLength(0);
  });

  it("[MED-004] presign is rate limited with the upload budget per owner", async () => {
    const send = () =>
      request("/api/admin/storage/presign", { method: "POST", cookie, body: { contentType: "image/png", size: 10 } });
    for (let i = 0; i < 3; i++) expect((await send()).status).toBe(200);
    const res = await send();
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
    expect((await res.json()).error.code).toBe("rate_limited");
    expect(budgets.upload.limit).toBe(30);
  });

  it("[MED-002] not configured gives 409 storage_not_configured and no secret in body or logs", async () => {
    getStorage = async () => {
      throw new StorageNotConfiguredError();
    };
    for (const [path, body] of [
      ["/api/admin/storage/test", undefined],
      ["/api/admin/storage/presign", { contentType: "image/png", size: 10 }],
    ] as const) {
      const res = await request(path, { method: "POST", cookie, body });
      expect(res.status).toBe(409);
      const text = await res.text();
      expect(JSON.parse(text).error).toMatchObject({ code: "storage_not_configured" });
      expect(JSON.parse(text).error.message).toMatch(/not configured/i);
      expect(text + logs.join("")).not.toContain(SECRET);
    }
  });

  it("[MED-005] GET /cors-rule returns the exact rule for the site origin", async () => {
    const res = await request("/api/admin/storage/cors-rule", { cookie });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      CORSRules: [
        {
          AllowedOrigins: ["https://plinth.example.com"],
          AllowedMethods: ["PUT"],
          AllowedHeaders: ["content-type"],
          MaxAgeSeconds: 3600,
        },
      ],
    });
  });

  it("[MED-006] API behavior runs on the in-memory fake driver", async () => {
    await request("/api/admin/storage/presign", { method: "POST", cookie, body: { contentType: "image/webp", size: 5 } });
    expect(fake.presigned).toHaveLength(1);
  });
});
