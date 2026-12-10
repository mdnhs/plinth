import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createAuth } from "@/features/auth";
import { createTestOwner, signInTestOwner } from "@/features/auth/testing";
import { createDb } from "@/server/db/client";
import { secret, siteSettings } from "@/server/db/schema";
import { SITE_SETTINGS_DEFAULTS, seed } from "@/server/db/seed";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

// The Next cache cannot run under Vitest. This stand-in keeps the public read memoized until revalidateTag
// expires its tag, so "the next public read reflects the save" is only true if the write revalidated.
const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));

const { createApp } = await import("@/server/app");
const { readSiteSettings } = await import("../server/queries");
const { publicThemeFrom } = await import("@/server/theme");

const testUrl = process.env.TEST_DATABASE_URL;

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select 1 from site_settings limit 1");
    await probe.query(`select 1 from "user" limit 1`);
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
    it("[SET-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const BASE = "http://localhost:3000";
const SECRET_VALUE = "ghp_SuperSecretTokenValue123456";

describe.skipIf(Boolean(notReady))(
  "site settings on the test database",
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
    const keySource = () => "k".repeat(40);

    // Memoized public read standing in for the 'use cache' entry tagged site-settings.
    let memo: ReturnType<typeof readSiteSettings> | undefined;
    revalidateTag.mockImplementation((tag: string) => {
      if (tag === "site-settings") memo = undefined;
    });
    const getSettings = () => (memo ??= readSiteSettings(db));
    const app = createApp({ auth: () => auth, settings: { db: () => db, keySource, getSettings } });

    let ip = 0;
    const request = (
      path: string,
      init: { method?: string; cookie?: string; body?: unknown } = {},
    ) => {
      const headers: Record<string, string> = {
        "x-forwarded-for": `10.9.0.${(ip = (ip + 1) % 250)}`,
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
      memo = undefined;
      revalidateTag.mockClear();
      const owner = await createTestOwner(auth);
      cookie = await signInTestOwner(auth, owner);
    });
    afterAll(async () => {
      await pool.end();
    });

    it("[SET-001] seed creates exactly one row with the documented defaults; a second row is impossible", async () => {
      await seed(db);
      await seed(db);
      const rows = await db.select().from(siteSettings);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ id: 1, ...SITE_SETTINGS_DEFAULTS, version: 1 });
      await expect(db.insert(siteSettings).values({ id: 2, title: "Other" })).rejects.toThrow();
    });

    it("[SET-002] with no row the read returns the documented defaults and never throws", async () => {
      const settings = await readSiteSettings(db);
      expect(settings).toEqual({
        ...SITE_SETTINGS_DEFAULTS,
        accentCustom: null,
        contactEmail: null,
        storage: { accountId: null, bucket: null, accessKeyId: null, publicBaseUrl: null },
        storageCheck: { ok: null, reason: null },
        seo: {
          metaTitle: null,
          ogImageKey: null,
          titleTemplate: null,
          indexingEnabled: true,
          sitemapEnabled: true,
          structuredDataEnabled: true,
          canonicalEnabled: true,
        },
        github: { username: null },
        version: 0,
        updatedAt: null,
      });
      const res = await request("/api/settings/public");
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ...SITE_SETTINGS_DEFAULTS, accentCustom: null });
    });

    it("[SET-003] a patch on a missing row with version 0 creates it; success increments version", async () => {
      const first = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 0, title: "Made" },
      });
      expect(first.status).toBe(200);
      expect(await first.json()).toMatchObject({ title: "Made", mode: "light", version: 1 });
      const second = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 1, mode: "dark" },
      });
      expect(second.status).toBe(200);
      expect(await second.json()).toMatchObject({ title: "Made", mode: "dark", version: 2 });
      const again = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 0, title: "Lost" },
      });
      expect(again.status).toBe(409);
    });

    it("[SET-003] a stale version gives 409 version_conflict and changes nothing", async () => {
      await seed(db);
      const ok = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 1, title: "One" },
      });
      expect(ok.status).toBe(200);
      const [before] = await db.select().from(siteSettings);
      revalidateTag.mockClear();
      const stale = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 1, title: "Stale", mode: "dark" },
      });
      expect(stale.status).toBe(409);
      expect((await stale.json()).error.code).toBe("version_conflict");
      const [after] = await db.select().from(siteSettings);
      expect(after).toEqual(before);
      expect(after).toMatchObject({ title: "One", version: 2 });
      expect(revalidateTag).not.toHaveBeenCalled();
    });

    it("[SET-003] two parallel PATCHes with the same version: exactly one wins", async () => {
      await seed(db);
      const [a, b] = await Promise.all([
        request("/api/admin/settings", {
          method: "PATCH",
          cookie,
          body: { version: 1, title: "A" },
        }),
        request("/api/admin/settings", {
          method: "PATCH",
          cookie,
          body: { version: 1, title: "B" },
        }),
      ]);
      expect([a.status, b.status].sort()).toEqual([200, 409]);
      const winner = a.status === 200 ? "A" : "B";
      const [row] = await db.select().from(siteSettings);
      expect(row).toMatchObject({ title: winner, version: 2 });
    });

    it("[SET-003] invalid values are 400 validation_failed and change nothing", async () => {
      await seed(db);
      for (const body of [
        { version: 1, title: "" },
        { version: 1, mode: "sepia" },
        { version: 1, description: "d".repeat(201) },
        { title: "x" },
      ]) {
        const res = await request("/api/admin/settings", { method: "PATCH", cookie, body });
        expect(res.status).toBe(400);
        expect((await res.json()).error.code).toBe("validation_failed");
      }
      expect((await db.select().from(siteSettings))[0]).toMatchObject({
        ...SITE_SETTINGS_DEFAULTS,
        version: 1,
      });
    });

    it("[SET-004] after a save the next public read shows the change, and the response came after revalidation", async () => {
      await seed(db);
      const before = await request("/api/settings/public");
      expect(await before.json()).toMatchObject({ mode: "light", accent: "green" });
      // Without revalidation the memoized read would still be served.
      const order: string[] = [];
      revalidateTag.mockImplementation((tag: string) => {
        order.push(`revalidate:${tag}`);
        if (tag === "site-settings") memo = undefined;
      });
      const res = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 1, title: "Fresh", mode: "dark", accent: "rose" },
      });
      order.push("response");
      expect(res.status).toBe(200);
      expect(order).toEqual(["revalidate:site-settings", "response"]);
      const after = await request("/api/settings/public");
      expect(await after.json()).toEqual({
        mode: "dark",
        accent: "rose",
        accentCustom: null,
        title: "Fresh",
        description: "",
      });
    });

    it("[SET-012] changing the theme revalidates site-settings so the next public request shows it", async () => {
      await seed(db);
      await request("/api/settings/public");
      const res = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 1, accent: "orange" },
      });
      expect(res.status).toBe(200);
      expect(revalidateTag).toHaveBeenCalledWith("site-settings", { expire: 0 });
      expect((await (await request("/api/settings/public")).json()).accent).toBe("orange");
    });

    it("[SET-012] the public theme read after a theme PATCH is the new theme (no stale cached theme)", async () => {
      await seed(db);
      // getPublicTheme() is publicThemeFrom(await getSiteSettings()); getSettings stands in for the cached read.
      expect(publicThemeFrom(await getSettings())).toEqual({ mode: "light", accent: "green" });
      const res = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 1, mode: "dark", accent: "violet" },
      });
      expect(res.status).toBe(200);
      expect(publicThemeFrom(await getSettings())).toEqual({ mode: "dark", accent: "violet" });
    });

    it("[SET-004] a revalidation failure after the write gives 500 revalidate_failed and the write stands", async () => {
      await seed(db);
      vi.spyOn(console, "error").mockImplementation(() => {});
      revalidateTag.mockImplementationOnce(() => {
        throw new Error("cache unavailable");
      });
      const res = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 1, title: "Kept" },
      });
      expect(res.status).toBe(500);
      expect((await res.json()).error.code).toBe("revalidate_failed");
      expect((await db.select().from(siteSettings))[0]).toMatchObject({
        title: "Kept",
        version: 2,
      });
    });

    it("[SET-005] the public route ignores foreign cookies and never sets one", async () => {
      await seed(db);
      await db
        .update(siteSettings)
        .set({ mode: "light", accent: "blue" })
        .where(eq(siteSettings.id, 1));
      const res = await app.request("/api/settings/public", {
        headers: { cookie: `plinth-mode=dark; plinth-accent=rose; ${cookie}` },
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({ mode: "light", accent: "blue" });
      expect(res.headers.getSetCookie()).toEqual([]);
      expect(res.headers.get("cache-control")).toBe(
        "public, s-maxage=60, stale-while-revalidate=300",
      );
    });

    it("[SET-006] the owner reads full settings; without a session the admin routes are 401", async () => {
      await seed(db);
      const res = await request("/api/admin/settings", { cookie });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        ...SITE_SETTINGS_DEFAULTS,
        storage: { accountId: null, bucket: null, accessKeyId: null, publicBaseUrl: null },
        github: { username: null },
        version: 1,
      });
      expect((await request("/api/admin/settings")).status).toBe(401);
      expect(
        (
          await request("/api/admin/settings", {
            method: "PATCH",
            body: { version: 1, title: "x" },
          })
        ).status,
      ).toBe(401);
    });

    it("[SET-008] storage and github fields are saved as plain settings and validated", async () => {
      await seed(db);
      const storage = {
        accountId: "0123456789abcdef0123456789abcdef",
        bucket: "plinth-media",
        accessKeyId: "AKIAIOSFODNN7EXAMPLE",
        publicBaseUrl: "https://media.example.com",
      };
      const res = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 1, storage, github: { username: "octocat" } },
      });
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        storage,
        github: { username: "octocat" },
        version: 2,
      });
      const partial = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 2, storage: { bucket: "other-bucket" } },
      });
      expect(await partial.json()).toMatchObject({
        storage: { ...storage, bucket: "other-bucket" },
      });
      const bad = await request("/api/admin/settings", {
        method: "PATCH",
        cookie,
        body: { version: 3, storage: { publicBaseUrl: "http://media.example.com" } },
      });
      expect(bad.status).toBe(400);
      const pub = JSON.stringify(await (await request("/api/settings/public")).json());
      expect(pub).not.toContain("plinth-media");
      expect(pub).not.toContain("octocat");
    });

    it("[SET-007] secrets are write-only: PUT, GET status and DELETE never return the value or ciphertext", async () => {
      const empty = await request("/api/admin/settings/secrets", { cookie });
      expect(await empty.json()).toEqual([
        { key: "github.token", configured: false, updatedAt: null },
        { key: "storage.r2.secretAccessKey", configured: false, updatedAt: null },
      ]);

      const put = await request("/api/admin/settings/secrets/github.token", {
        method: "PUT",
        cookie,
        body: { value: SECRET_VALUE },
      });
      expect(put.status).toBe(200);
      const putText = await put.text();
      expect(putText).not.toContain(SECRET_VALUE);
      expect(JSON.parse(putText)).toEqual({
        key: "github.token",
        configured: true,
        updatedAt: expect.any(String),
      });

      const [row] = await db.select().from(secret).where(eq(secret.key, "github.token"));
      expect(row!.ciphertext.includes(Buffer.from(SECRET_VALUE))).toBe(false);

      const list = await request("/api/admin/settings/secrets", { cookie });
      const listText = await list.text();
      expect(listText).not.toContain(SECRET_VALUE);
      expect(listText).not.toContain(row!.ciphertext.toString("base64"));
      expect(listText).not.toContain(row!.ciphertext.toString("hex"));
      expect(JSON.parse(listText)).toEqual([
        { key: "github.token", configured: true, updatedAt: expect.any(String) },
        { key: "storage.r2.secretAccessKey", configured: false, updatedAt: null },
      ]);
      for (const path of ["/api/admin/settings", "/api/settings/public"]) {
        expect(await (await request(path, { cookie })).text()).not.toContain(SECRET_VALUE);
      }

      const del = await request("/api/admin/settings/secrets/github.token", {
        method: "DELETE",
        cookie,
      });
      expect(del.status).toBe(200);
      expect(await del.json()).toEqual({ key: "github.token", configured: false, updatedAt: null });
      expect(await db.select().from(secret)).toHaveLength(0);
    });

    it("[SET-007] an unknown key or an empty value is 400 and nothing is stored", async () => {
      const unknown = await request("/api/admin/settings/secrets/aws.root", {
        method: "PUT",
        cookie,
        body: { value: "x" },
      });
      expect(unknown.status).toBe(400);
      expect(
        (await request("/api/admin/settings/secrets/aws.root", { method: "DELETE", cookie }))
          .status,
      ).toBe(400);
      const empty = await request("/api/admin/settings/secrets/github.token", {
        method: "PUT",
        cookie,
        body: { value: "" },
      });
      expect(empty.status).toBe(400);
      expect(await db.select().from(secret)).toHaveLength(0);
      // No session: 401 before the key is even looked at.
      const anon = await request("/api/admin/settings/secrets/github.token", {
        method: "PUT",
        body: { value: "x" },
      });
      expect(anon.status).toBe(401);
    });
  },
);
