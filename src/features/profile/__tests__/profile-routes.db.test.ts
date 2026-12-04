import { randomBytes } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { Pool } from "pg";
import sharp from "sharp";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { collectOverviewData } from "@/features/admin-shell";
import { createAuth } from "@/features/auth";
import { createTestOwner, listAdminRoutes, signInTestOwner } from "@/features/auth/testing";
import { createFakeStorage } from "@/features/storage/testing";
import { cacheTags } from "@/server/cache";
import { createDb } from "@/server/db/client";
import { profile, siteSettings } from "@/server/db/schema";
import { PROFILE_DEFAULTS, SITE_SETTINGS_DEFAULTS, seed } from "@/server/db/seed";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";
import { StorageNotConfiguredError } from "@/server/errors";

const revalidatedTags: string[] = [];
vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: (tag: string) => {
    revalidatedTags.push(tag);
  },
}));

const { createApp } = await import("@/server/app");
const { PUBLIC_PROFILE_CACHE_CONTROL, readPublishedProfile, registerProfileOverview } =
  await import("../index");

const testUrl = process.env.TEST_DATABASE_URL;
async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select 1 from profile limit 1");
    await probe.query("select 1 from site_settings limit 1");
    return undefined;
  } catch {
    return "profile table missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[PRO-001] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

const BASE = "http://localhost:3000";

async function authedHeaders(auth: ReturnType<typeof createAuth>) {
  const owner = await createTestOwner(auth);
  const cookie = await signInTestOwner(auth, owner);
  return {
    Cookie: cookie,
    Origin: BASE,
    "Content-Type": "application/json",
  };
}

describe.skipIf(Boolean(notReady))("profile database & API routes", { timeout: 30_000 }, () => {
  const { db, pool } = createDb(testUrl!);
  const auth = createAuth({
    db,
    secret: randomBytes(32).toString("hex"),
    baseURL: BASE,
    trustedOrigins: [BASE],
    production: false,
  });
  const fakeStorage = createFakeStorage();
  let storageConfigured = true;

  const app = createApp({
    auth: () => auth,
    profile: {
      db: () => db,
      getPublished: () => readPublishedProfile(db),
      getStorage: async () => {
        if (!storageConfigured) throw new StorageNotConfiguredError();
        return fakeStorage;
      },
    },
    settings: { db: () => db },
  });

  beforeEach(async () => {
    await resetTestDb();
    revalidatedTags.length = 0;
    fakeStorage.objects.clear();
    fakeStorage.presigned.length = 0;
    storageConfigured = true;
  });

  afterAll(async () => {
    await pool.end();
  });

  it("[PRO-001] [PRO-002] single-row constraint holds, missing row falls back safely without throwing", async () => {
    const empty = await readPublishedProfile(db);
    expect(empty.fullName).toBe(PROFILE_DEFAULTS.fullName);
    expect(empty.version).toBe(0);

    await seed(db);
    const seeded = await readPublishedProfile(db);
    expect(seeded.fullName).toBe(PROFILE_DEFAULTS.fullName);
    expect(seeded.version).toBe(1);

    // Second row blocked by id = 1 check constraint
    await expect(
      db.execute(
        sql`insert into profile (id, full_name, cover_bg_config) values (2, 'Duplicate', '{}'::jsonb)`,
      ),
    ).rejects.toThrow();
  });

  it("[PRO-003] [PRO-004] [PRO-005] draft isolation, optimistic 409 lock, publish revalidation, and discard", async () => {
    await seed(db);
    const headers = await authedHeaders(auth);

    const initialRes = await app.request("/api/admin/profile", { headers });
    expect(initialRes.status).toBe(200);
    const initial = await initialRes.json();
    expect(initial.version).toBe(1);
    expect(initial.hasDraft).toBe(false);

    // Save draft: updates draft only, published remains unchanged, no public tag revalidation
    const draftPayload = { ...initial.editing, fullName: "Draft Rivera", bio: "Updated draft bio" };
    const draftRes = await app.request("/api/admin/profile/draft", {
      method: "PUT",
      headers,
      body: JSON.stringify({ version: 1, profile: draftPayload }),
    });
    expect(draftRes.status).toBe(200);
    const afterDraft = await draftRes.json();
    expect(afterDraft.hasDraft).toBe(true);
    expect(afterDraft.editing.fullName).toBe("Draft Rivera");
    expect(afterDraft.published.fullName).toBe(PROFILE_DEFAULTS.fullName);
    expect(afterDraft.version).toBe(2);
    expect(revalidatedTags).not.toContain(cacheTags.profile);

    // Public read still returns published value
    const publicWhileDraft = await app.request("/api/profile/public");
    expect(publicWhileDraft.status).toBe(200);
    expect(publicWhileDraft.headers.get("cache-control")).toBe(PUBLIC_PROFILE_CACHE_CONTROL);
    expect((await publicWhileDraft.json()).fullName).toBe(PROFILE_DEFAULTS.fullName);

    // Stale version fails with 409 version_conflict
    const conflictRes = await app.request("/api/admin/profile/draft", {
      method: "PUT",
      headers,
      body: JSON.stringify({ version: 1, profile: draftPayload }),
    });
    expect(conflictRes.status).toBe(409);
    expect((await conflictRes.json()).error.code).toBe("version_conflict");

    // Publish promotes draft -> published and revalidates profile + site-settings
    const publishRes = await app.request("/api/admin/profile/publish", {
      method: "POST",
      headers,
      body: JSON.stringify({ version: 2, profile: draftPayload }),
    });
    expect(publishRes.status).toBe(200);
    const afterPublish = await publishRes.json();
    expect(afterPublish.hasDraft).toBe(false);
    expect(afterPublish.published.fullName).toBe("Draft Rivera");
    expect(afterPublish.version).toBe(3);
    expect(revalidatedTags).toContain(cacheTags.profile);
    expect(revalidatedTags).toContain(cacheTags.siteSettings);

    // Create another draft and discard it
    await app.request("/api/admin/profile/draft", {
      method: "PUT",
      headers,
      body: JSON.stringify({ version: 3, profile: { ...draftPayload, fullName: "Temp Name" } }),
    });
    const discardRes = await app.request("/api/admin/profile/discard", {
      method: "POST",
      headers,
      body: JSON.stringify({ version: 4 }),
    });
    expect(discardRes.status).toBe(200);
    const afterDiscard = await discardRes.json();
    expect(afterDiscard.hasDraft).toBe(false);
    expect(afterDiscard.editing.fullName).toBe("Draft Rivera");
  });

  it("[PRO-008] public route resolves uploaded asset URLs cleanly and omits draft/unpublished secrets", async () => {
    await db
      .insert(siteSettings)
      .values({
        id: 1,
        ...SITE_SETTINGS_DEFAULTS,
        storagePublicBaseUrl: "https://cdn.example.com/",
      });
    await seed(db);
    await db
      .update(profile)
      .set({
        avatarKey: "uploads/2026/avatar-w512.webp",
        avatarVariants: [
          { width: 128, key: "uploads/2026/avatar-w128.webp" },
          { width: 512, key: "uploads/2026/avatar-w512.webp" },
        ],
        draft: { ...PROFILE_DEFAULTS, fullName: "Hidden Draft" },
        socialLinks: [
          { id: "gh", platform: "github", url: "https://github.com/a", enabled: true },
          { id: "fb", platform: "facebook", url: "https://fb.com/hidden", enabled: false },
        ],
      })
      .where(eq(profile.id, 1));

    const res = await app.request("/api/profile/public");
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.fullName).toBe(PROFILE_DEFAULTS.fullName);
    expect(body.avatarUrl).toBe("https://cdn.example.com/uploads/2026/avatar-w512.webp");
    expect(body.avatarVariants).toEqual([
      { width: 128, url: "https://cdn.example.com/uploads/2026/avatar-w128.webp" },
      { width: 512, url: "https://cdn.example.com/uploads/2026/avatar-w512.webp" },
    ]);
    expect(body.socialLinks).toHaveLength(1);
    expect(body.socialLinks[0].id).toBe("gh");
  });

  it("[PRO-014] [PRO-015] [PRO-016] admin profile & media routes reject signed-out requests and return 409 when storage is unconfigured", async () => {
    const unauthRoutes = [
      await app.request("/api/admin/profile"),
      await app.request("/api/admin/profile/draft", {
        method: "PUT",
        headers: { "Content-Type": "application/json", Origin: BASE },
        body: "{}",
      }),
      await app.request("/api/admin/profile/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: BASE },
        body: "{}",
      }),
      await app.request("/api/admin/profile/discard", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: BASE },
        body: "{}",
      }),
      await app.request("/api/admin/profile/media/process", {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: BASE },
        body: "{}",
      }),
    ];
    for (const r of unauthRoutes) expect(r.status).toBe(401);

    // Also verify every admin route registered in Hono includes requireOwner
    const adminRoutes = listAdminRoutes(app);
    expect(adminRoutes.every((route) => route.guarded)).toBe(true);

    const headers = await authedHeaders(auth);
    storageConfigured = false;
    const unconfiguredRes = await app.request("/api/admin/profile/media/process", {
      method: "POST",
      headers,
      body: JSON.stringify({ key: "uploads/2026/a.png", kind: "avatar" }),
    });
    expect(unconfiguredRes.status).toBe(409);
    expect((await unconfiguredRes.json()).error.code).toBe("storage_not_configured");

    // Configure fake storage and process a 420x420 PNG upload end-to-end
    storageConfigured = true;
    const rawPng = await sharp({
      create: { width: 420, height: 420, channels: 4, background: { r: 0, g: 120, b: 80, alpha: 1 } },
    })
      .png()
      .toBuffer();
    await fakeStorage.put("uploads/2026/raw-avatar.png", new Uint8Array(rawPng), "image/png");
    const okRes = await app.request("/api/admin/profile/media/process", {
      method: "POST",
      headers,
      body: JSON.stringify({ key: "uploads/2026/raw-avatar.png", kind: "avatar" }),
    });
    expect(okRes.status).toBe(200);
    const body = await okRes.json();
    expect(body.kind).toBe("avatar");
    expect(body.variants).toHaveLength(3);
  });

  it("[PRO-043] Overview registry receives profile completeness and attention items", async () => {
    await seed(db);
    registerProfileOverview(() => db);
    const snap = await collectOverviewData();
    const checks = snap.checklist.filter((c) => c.id.startsWith("profile-"));
    expect(checks).toHaveLength(2);
    expect(checks.every((c) => !c.done)).toBe(true);
    expect(snap.attention.some((a) => a.id === "profile-photo-bio")).toBe(true);
  });
});
