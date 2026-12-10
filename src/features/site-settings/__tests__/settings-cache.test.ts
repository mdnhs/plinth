import { beforeEach, describe, expect, it, vi } from "vitest";
import { cacheTags } from "@/server/cache";
import type { SiteSettings } from "../schemas/settings";

// Unit tests cannot run the Next cache: getSiteSettings is a thin 'use cache' wrapper over readSiteSettings, so
// here we assert its tag and lifetime, and that writes go through commitAndRevalidate with the settings tag.
const cacheTag = vi.fn();
const cacheLife = vi.fn();
const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({
  cacheTag: (...a: unknown[]) => cacheTag(...a),
  cacheLife: (...a: unknown[]) => cacheLife(...a),
  revalidateTag: (...a: unknown[]) => revalidateTag(...a),
}));

const fakeDb = { fake: true };
vi.mock("@/server/db/client", () => ({ getDb: () => fakeDb }));

const sample: SiteSettings = {
  mode: "dark",
  accent: "blue",
  accentCustom: null,
  title: "Saved",
  description: "",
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
  version: 2,
  updatedAt: new Date(0),
};
const readSiteSettings = vi.fn<(db: unknown) => Promise<SiteSettings>>(async () => sample);
const writeSiteSettings = vi.fn<(db: unknown, patch: unknown) => Promise<SiteSettings>>(
  async () => ({
    ...sample,
    version: 3,
  }),
);
vi.mock("../server/queries", async (original) => ({
  ...(await original<typeof import("../server/queries")>()),
  readSiteSettings: (db: unknown) => readSiteSettings(db),
  writeSiteSettings: (db: unknown, patch: unknown) => writeSiteSettings(db, patch),
}));

const { getSiteSettings, updateSiteSettings } = await import("../server/service");
const { RevalidateFailedError } = await import("@/server/cache");

beforeEach(() => {
  vi.clearAllMocks();
  revalidateTag.mockReset();
});

describe("settings cache wiring", () => {
  it("[SET-002] getSiteSettings is tagged site-settings with an explicit lifetime and reads the database", async () => {
    expect(await getSiteSettings()).toBe(sample);
    expect(cacheTag).toHaveBeenCalledWith("site-settings");
    expect(cacheTag).toHaveBeenCalledWith(cacheTags.siteSettings);
    expect(cacheLife).toHaveBeenCalledWith("max");
    expect(readSiteSettings).toHaveBeenCalledWith(fakeDb);
  });

  it("[SET-012] a successful update revalidates site-settings after the write, before returning", async () => {
    const order: string[] = [];
    writeSiteSettings.mockImplementationOnce(async () => {
      order.push("write");
      return { ...sample, version: 3 };
    });
    revalidateTag.mockImplementation((tag: string) => order.push(`revalidate:${tag}`));
    const result = await updateSiteSettings({ version: 2, mode: "light" });
    order.push("returned");
    expect(result.version).toBe(3);
    expect(order).toEqual(["write", "revalidate:site-settings", "returned"]);
    expect(revalidateTag).toHaveBeenCalledWith("site-settings", { expire: 0 });
    expect(writeSiteSettings).toHaveBeenCalledWith(fakeDb, { version: 2, mode: "light" });
  });

  it("[SET-004] a revalidation failure after the write rejects with RevalidateFailedError", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    revalidateTag.mockImplementation(() => {
      throw new Error("cache down");
    });
    await expect(updateSiteSettings({ version: 2, title: "New" })).rejects.toBeInstanceOf(
      RevalidateFailedError,
    );
    expect(writeSiteSettings).toHaveBeenCalledTimes(1);
  });

  it("[SET-003] a failed write (stale version) revalidates nothing", async () => {
    const { VersionConflictError } = await import("@/server/errors");
    writeSiteSettings.mockRejectedValueOnce(new VersionConflictError());
    await expect(updateSiteSettings({ version: 1, title: "x" })).rejects.toBeInstanceOf(
      VersionConflictError,
    );
    expect(revalidateTag).not.toHaveBeenCalled();
  });
});
