import { Pool } from "pg";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createDb } from "@/server/db/client";
import { siteSettings } from "@/server/db/schema";
import { seed } from "@/server/db/seed";
import { resetTestDb } from "@/server/db/test-helpers";
import { testDbNotReadyReason } from "@/server/db/test-ready";

vi.mock("next/cache", () => ({ cacheTag: () => {}, cacheLife: () => {}, revalidateTag: () => {} }));

const { readSiteSettings, updateSiteSettings } = await import("@/features/site-settings");
const { runSeoCheck } = await import("../server/seo-check");

const testUrl = process.env.TEST_DATABASE_URL;

async function notReadyReason(): Promise<string | undefined> {
  const base = await testDbNotReadyReason(testUrl);
  if (base) return base;
  const probe = new Pool({ connectionString: testUrl, max: 1, connectionTimeoutMillis: 5000 });
  try {
    await probe.query("select seo_check_at from site_settings limit 1");
    return undefined;
  } catch {
    return "site_settings is missing (run `pnpm db:migrate:test`)";
  } finally {
    await probe.end().catch(() => {});
  }
}

const notReady = await notReadyReason();
if (notReady) {
  const message = `Integration tests need a prepared test branch: ${notReady}`;
  if (process.env.CI) {
    it("[SEO-024] the test database is prepared in CI", () => {
      throw new Error(message);
    });
  } else {
    console.warn(`[skipped] ${message}`);
  }
}

describe.skipIf(Boolean(notReady))("SEO check storage", { timeout: 30_000 }, () => {
  const { db, pool } = createDb(testUrl!);

  beforeEach(async () => {
    await resetTestDb();
  });
  afterAll(async () => {
    await pool.end();
  });

  it("[SEO-024] a check on a database without a settings row does not break a Settings form loaded at version 0", async () => {
    const loaded = await readSiteSettings(db);
    expect(loaded.version).toBe(0);

    const result = await runSeoCheck(db);
    expect(result.totalChecks).toBeGreaterThan(0);

    // The form still holds version 0: its save must succeed (no spurious 409).
    const saved = await updateSiteSettings({ version: loaded.version, title: "After check" }, { db });
    expect(saved.title).toBe("After check");
    expect(saved.version).toBe(1);
  });

  it("[SEO-024] with a settings row the check result is stored without changing the settings version", async () => {
    await seed(db);
    const before = await readSiteSettings(db);
    const result = await runSeoCheck(db);
    const [row] = await db.select().from(siteSettings);
    expect(row?.seoCheckAt?.toISOString()).toBe(result.checkedAt);
    expect(row?.seoCheckResult?.score).toBe(result.score);
    expect(row?.version).toBe(before.version);
    const saved = await updateSiteSettings({ version: before.version, title: "Still fine" }, { db });
    expect(saved.title).toBe("Still fine");
  });
});
