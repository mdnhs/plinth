import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { createTestOwner, listAdminRoutes, signInTestOwner } from "@/features/auth/testing";
import { createDb } from "@/server/db/client";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { StorageNotConfiguredError } from "@/server/errors";
import { budgets } from "@/server/rate-limit/budgets";
import { saveSecret } from "@/server/secrets-store";
import { secret, siteSettings } from "@/server/db/schema";
import { readSecret } from "@/server/secrets-store";
import { rateLimit } from "@/server/rate-limit/postgres";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));
// Stands in for a warm instance whose cached settings read is stale: getStorage must never use it.
vi.mock("@/features/site-settings", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/features/site-settings")>()),
  getSiteSettings: async () => {
    throw new Error(
      "getStorage must read the settings uncached, not through the cached getSiteSettings",
    );
  },
}));
const { createApp } = await import("@/server/app");
const { createFakeStorage } = await import("../server/fake-driver");
const { getStorage: realGetStorage } = await import("../server/get-storage");
const { createR2Driver } = await import("../server/r2-driver");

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

describe.skipIf(Boolean(notReady))(
  "storage routes on the test database",
  { timeout: 30_000 },
  () => {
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
    const request = (
      path: string,
      init: { method?: string; cookie?: string; body?: unknown } = {},
    ) => {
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
        expect(
          (await request(path, { method, body: method === "POST" ? {} : undefined })).status,
        ).toBe(401);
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

    it("[EXP-010] POST /presign accepts an SVG only for the logo purpose and signs it as a download, never as SVG", async () => {
      const ok = await request("/api/admin/storage/presign", {
        method: "POST",
        cookie,
        body: { contentType: "image/svg+xml", size: 2048, purpose: "logo" },
      });
      expect(ok.status).toBe(200);
      const body = await ok.json();
      expect(body.key).toMatch(/^uploads\/\d{4}\/[0-9a-f-]{36}\.svg$/);
      // Until the server rasterises and deletes it, the raw SVG object is stored as an opaque download.
      expect(body.headers).toEqual({ "Content-Type": "application/octet-stream" });
      expect(fake.presigned).toEqual([
        { key: body.key, contentType: "application/octet-stream", maxBytes: 2048 },
      ]);
      for (const bad of [
        { contentType: "image/svg+xml", size: 2048 },
        { contentType: "image/svg+xml", size: 2048, purpose: "photo" },
        { contentType: "image/svg+xml", size: 2 * 1024 * 1024, purpose: "logo" },
      ]) {
        const res = await request("/api/admin/storage/presign", { method: "POST", cookie, body: bad });
        expect(res.status, JSON.stringify(bad)).toBe(400);
      }
      expect(fake.presigned).toHaveLength(1);
    });

    it("[MED-004] presign is rate limited with the upload budget per owner", async () => {
      const send = () =>
        request("/api/admin/storage/presign", {
          method: "POST",
          cookie,
          body: { contentType: "image/png", size: 10 },
        });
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

    it("[MED-004] a 409 not configured does not use up the upload budget", async () => {
      const real = getStorage;
      getStorage = async () => {
        throw new StorageNotConfiguredError();
      };
      const send = () =>
        request("/api/admin/storage/presign", {
          method: "POST",
          cookie,
          body: { contentType: "image/png", size: 10 },
        });
      for (let i = 0; i < 5; i++) expect((await send()).status).toBe(409);
      getStorage = real;
      for (let i = 0; i < 3; i++) expect((await send()).status).toBe(200);
    });

    describe("with the real getStorage wiring and the secrets store", () => {
      const MARKER = "MARKER-r2-secret-9f3a7c1e5b2d4a60";
      const keySource = () => "k".repeat(40);
      const full = {
        accountId: "0123456789abcdef0123456789abcdef",
        bucket: "media",
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        publicBaseUrl: "https://cdn.example.com",
      };
      const wire = (
        storage: Record<string, string | null>,
        createDriver?: (
          c: import("../server/r2-driver").R2Config,
        ) => import("../server/driver").StorageDriver,
      ) => {
        // The settings read is a literal (the cached read needs Next); the secret goes through the real store.
        getStorage = (() =>
          realGetStorage({
            getSettings: async () => ({ storage }) as never,
            readSecret: (k) => readSecret(k, { db, keySource }),
            createDriver,
          })) as never;
      };

      it("[MED-002] the default settings read is uncached: a bucket changed in the database is used at once", async () => {
        await saveSecret("storage.r2.secretAccessKey", MARKER, { db, keySource });
        await db.insert(siteSettings).values({
          id: 1,
          title: "Test",
          storageAccountId: full.accountId,
          storageBucket: "media-old",
          storageAccessKeyId: full.accessKeyId,
          storagePublicBaseUrl: full.publicBaseUrl,
        });
        const seen: string[] = [];
        const build = () =>
          realGetStorage({
            db,
            readSecret: (k) => readSecret(k, { db, keySource }),
            createDriver: (config) => {
              seen.push(`${config.bucket}/${config.accessKeyId}`);
              return createFakeStorage();
            },
          });
        await build();
        // No revalidation, no cache call: the next getStorage must see the new row.
        await db
          .update(siteSettings)
          .set({ storageBucket: "media-new", storageAccessKeyId: "AKIANEWKEYEXAMPLE000" });
        await build();
        expect(seen).toEqual([`media-old/${full.accessKeyId}`, "media-new/AKIANEWKEYEXAMPLE000"]);
      });

      it("[MED-002] a missing setting gives 409 and the stored secret appears nowhere", async () => {
        await saveSecret("storage.r2.secretAccessKey", MARKER, { db, keySource });
        wire({ ...full, bucket: null });
        for (const [path, body] of [
          ["/api/admin/storage/test", undefined],
          ["/api/admin/storage/presign", { contentType: "image/png", size: 10 }],
        ] as const) {
          const res = await request(path, { method: "POST", cookie, body });
          expect(res.status).toBe(409);
          const text = await res.text();
          expect(JSON.parse(text).error.code).toBe("storage_not_configured");
          expect(text + logs.join("")).not.toContain(MARKER);
        }
      });

      it("[MED-002] a missing secret gives 409", async () => {
        wire(full);
        const res = await request("/api/admin/storage/test", { method: "POST", cookie });
        expect(res.status).toBe(409);
        expect((await res.json()).error.code).toBe("storage_not_configured");
      });

      it("[MED-002] a secret that cannot be decrypted gives 409 asking to re-enter it", async () => {
        await saveSecret("storage.r2.secretAccessKey", MARKER, { db, keySource });
        await db
          .update(secret)
          .set({ ciphertext: Buffer.from("tampered-bytes-xxxxxxxxxxxxxxxxxxx") })
          .where(eq(secret.key, "storage.r2.secretAccessKey"));
        wire(full);
        const res = await request("/api/admin/storage/test", { method: "POST", cookie });
        expect(res.status).toBe(409);
        const text = await res.text();
        expect(JSON.parse(text).error.code).toBe("storage_not_configured");
        expect(JSON.parse(text).error.message).toMatch(/enter the secret access key again/i);
        expect(text + logs.join("")).not.toContain(MARKER);
      });

      it("[MED-003] wrong credentials through the real driver give ok false and no secret anywhere", async () => {
        await saveSecret("storage.r2.secretAccessKey", MARKER, { db, keySource });
        const denied = Object.assign(new Error(`denied ${MARKER}`), {
          name: "InvalidAccessKeyId",
          $metadata: { httpStatusCode: 403 },
        });
        wire(full, (config) =>
          createR2Driver({ ...config, client: { send: async () => Promise.reject(denied) } }),
        );
        const res = await request("/api/admin/storage/test", { method: "POST", cookie });
        expect(res.status).toBe(200);
        const text = await res.text();
        expect(JSON.parse(text)).toEqual({ ok: false, reason: "bad_credentials" });
        expect(text + logs.join("")).not.toContain(MARKER);
      });
    });

    it("[MED-005] GET /cors-rule returns the exact rule for the site origin", async () => {
      const res = await request("/api/admin/storage/cors-rule", { cookie });
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual([
        {
          AllowedOrigins: ["https://plinth.example.com"],
          AllowedMethods: ["PUT"],
          AllowedHeaders: ["Content-Type"],
          ExposeHeaders: ["ETag"],
          MaxAgeSeconds: 3600,
        },
      ]);
    });

    it("[MED-006] API behavior runs on the in-memory fake driver", async () => {
      await request("/api/admin/storage/presign", {
        method: "POST",
        cookie,
        body: { contentType: "image/webp", size: 5 },
      });
      expect(fake.presigned).toHaveLength(1);
    });
  },
);
