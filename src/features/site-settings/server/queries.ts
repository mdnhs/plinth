import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { siteSettings, type SeoCheckStoredResult } from "@/server/db/schema";
import { SITE_SETTINGS_DEFAULTS } from "@/server/db/seed";
import { VersionConflictError } from "@/server/errors";
import type { SettingsPatch, SiteSettings } from "../schemas/settings";

const ROW_ID = 1;

type Row = typeof siteSettings.$inferSelect;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
/** The process database or a transaction: a slice may write the settings row inside its own transaction (GHB-007). */
export type SettingsExecutor = Db | Tx;
type Columns = Partial<typeof siteSettings.$inferInsert>;

/** The documented defaults, returned when the row is missing (version 0 = no row yet). */
export function defaultSiteSettings(): SiteSettings {
  return {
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
  };
}

function toSettings(row: Row): SiteSettings {
  return {
    // The table's check constraints guarantee these values.
    mode: row.mode as SiteSettings["mode"],
    accent: row.accent as SiteSettings["accent"],
    accentCustom: row.accentCustom,
    title: row.title,
    description: row.description,
    contactEmail: row.contactEmail,
    storage: {
      accountId: row.storageAccountId,
      bucket: row.storageBucket,
      accessKeyId: row.storageAccessKeyId,
      publicBaseUrl: row.storagePublicBaseUrl,
    },
    storageCheck: {
      ok: row.storageCheckOk,
      reason: row.storageCheckReason,
    },
    seo: {
      metaTitle: row.metaTitle,
      ogImageKey: row.ogImageKey,
      titleTemplate: row.titleTemplate,
      indexingEnabled: row.seoIndexingEnabled,
      sitemapEnabled: row.seoSitemapEnabled,
      structuredDataEnabled: row.seoStructuredDataEnabled,
      canonicalEnabled: row.seoCanonicalEnabled,
    },
    github: { username: row.githubUsername },
    version: row.version,
    updatedAt: row.updatedAt,
  };
}

function toColumns(patch: SettingsPatch): Columns {
  const { storage, seo, github } = patch;
  const columns: Columns = {};
  if (patch.mode !== undefined) columns.mode = patch.mode;
  if (patch.accent !== undefined) columns.accent = patch.accent;
  if (patch.accentCustom !== undefined) columns.accentCustom = patch.accentCustom;
  if (patch.title !== undefined) columns.title = patch.title;
  if (patch.description !== undefined) columns.description = patch.description;
  if (patch.contactEmail !== undefined) columns.contactEmail = patch.contactEmail;
  if (storage?.accountId !== undefined) columns.storageAccountId = storage.accountId;
  if (storage?.bucket !== undefined) columns.storageBucket = storage.bucket;
  if (storage?.accessKeyId !== undefined) columns.storageAccessKeyId = storage.accessKeyId;
  if (storage?.publicBaseUrl !== undefined) columns.storagePublicBaseUrl = storage.publicBaseUrl;
  // Clear cached connection result when storage configuration fields change.
  if (storage && Object.keys(storage).length > 0) {
    columns.storageCheckOk = null;
    columns.storageCheckReason = null;
  }
  if (seo?.metaTitle !== undefined) columns.metaTitle = seo.metaTitle;
  if (seo?.ogImageKey !== undefined) columns.ogImageKey = seo.ogImageKey;
  if (seo?.titleTemplate !== undefined) columns.titleTemplate = seo.titleTemplate;
  if (seo?.indexingEnabled !== undefined) columns.seoIndexingEnabled = seo.indexingEnabled;
  if (seo?.sitemapEnabled !== undefined) columns.seoSitemapEnabled = seo.sitemapEnabled;
  if (seo?.structuredDataEnabled !== undefined) {
    columns.seoStructuredDataEnabled = seo.structuredDataEnabled;
  }
  if (seo?.canonicalEnabled !== undefined) columns.seoCanonicalEnabled = seo.canonicalEnabled;
  if (github?.username !== undefined) columns.githubUsername = github.username;
  return columns;
}

/** Uncached read of the single row; defaults when it is missing (SET-002). */
export async function readSiteSettings(db: SettingsExecutor): Promise<SiteSettings> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, ROW_ID));
  return row ? toSettings(row) : defaultSiteSettings();
}

/**
 * One atomic statement per write (SET-003). With `version >= 1`: `UPDATE ... WHERE version = $v RETURNING`, so of
 * two writers holding the same version exactly one matches. With `version 0` (no row yet): an insert that does
 * nothing on conflict. No row back means the version was stale: VersionConflictError, nothing written.
 */
export async function writeSiteSettings(
  db: SettingsExecutor,
  patch: SettingsPatch,
): Promise<SiteSettings> {
  const columns = toColumns(patch);
  const [row] =
    patch.version === 0
      ? await db
          .insert(siteSettings)
          .values({ ...SITE_SETTINGS_DEFAULTS, ...columns, id: ROW_ID, version: 1 })
          .onConflictDoNothing()
          .returning()
      : await db
          .update(siteSettings)
          .set({ ...columns, version: sql`${siteSettings.version} + 1` })
          .where(and(eq(siteSettings.id, ROW_ID), eq(siteSettings.version, patch.version)))
          .returning();
  if (!row) throw new VersionConflictError();
  return toSettings(row);
}

/** Updates stored R2 connection check outcome without colliding with editor optimistic locks. */
export async function writeStorageCheck(
  db: Db,
  ok: boolean | null,
  reason: string | null,
): Promise<void> {
  await db
    .update(siteSettings)
    .set({ storageCheckOk: ok, storageCheckReason: reason })
    .where(eq(siteSettings.id, ROW_ID));
}

export async function readSeoCheckRecord(
  db: Db,
): Promise<{ checkedAt: Date | null; result: SeoCheckStoredResult | null }> {
  const [row] = await db
    .select({ checkedAt: siteSettings.seoCheckAt, result: siteSettings.seoCheckResult })
    .from(siteSettings)
    .where(eq(siteSettings.id, ROW_ID));
  return { checkedAt: row?.checkedAt ?? null, result: row?.result ?? null };
}

/**
 * Stores the last SEO check (SEO-024) on the existing settings row, outside the editor's optimistic lock (version
 * unchanged). It never creates the row: a row created here would carry version 1 and make a Settings form loaded
 * at version 0 (no row yet) fail with a spurious 409. Without a row the result is returned but not stored.
 */
export async function writeSeoCheckRecord(
  db: Db,
  checkedAt: Date,
  result: SeoCheckStoredResult,
): Promise<void> {
  await db
    .update(siteSettings)
    .set({ seoCheckAt: checkedAt, seoCheckResult: result })
    .where(eq(siteSettings.id, ROW_ID));
}
