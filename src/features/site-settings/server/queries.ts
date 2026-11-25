import { and, eq, sql } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import { siteSettings } from "@/server/db/schema";
import { SITE_SETTINGS_DEFAULTS } from "@/server/db/seed";
import { VersionConflictError } from "@/server/errors";
import type { SettingsPatch, SiteSettings } from "../schemas/settings";

const ROW_ID = 1;

type Row = typeof siteSettings.$inferSelect;
type Columns = Partial<typeof siteSettings.$inferInsert>;

/** The documented defaults, returned when the row is missing (version 0 = no row yet). */
export function defaultSiteSettings(): SiteSettings {
  return {
    ...SITE_SETTINGS_DEFAULTS,
    storage: { accountId: null, bucket: null, accessKeyId: null, publicBaseUrl: null },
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
    title: row.title,
    description: row.description,
    storage: {
      accountId: row.storageAccountId,
      bucket: row.storageBucket,
      accessKeyId: row.storageAccessKeyId,
      publicBaseUrl: row.storagePublicBaseUrl,
    },
    github: { username: row.githubUsername },
    version: row.version,
    updatedAt: row.updatedAt,
  };
}

function toColumns(patch: SettingsPatch): Columns {
  const { storage, github } = patch;
  const columns: Columns = {};
  if (patch.mode !== undefined) columns.mode = patch.mode;
  if (patch.accent !== undefined) columns.accent = patch.accent;
  if (patch.title !== undefined) columns.title = patch.title;
  if (patch.description !== undefined) columns.description = patch.description;
  if (storage?.accountId !== undefined) columns.storageAccountId = storage.accountId;
  if (storage?.bucket !== undefined) columns.storageBucket = storage.bucket;
  if (storage?.accessKeyId !== undefined) columns.storageAccessKeyId = storage.accessKeyId;
  if (storage?.publicBaseUrl !== undefined) columns.storagePublicBaseUrl = storage.publicBaseUrl;
  if (github?.username !== undefined) columns.githubUsername = github.username;
  return columns;
}

/** Uncached read of the single row; defaults when it is missing (SET-002). */
export async function readSiteSettings(db: Db): Promise<SiteSettings> {
  const [row] = await db.select().from(siteSettings).where(eq(siteSettings.id, ROW_ID));
  return row ? toSettings(row) : defaultSiteSettings();
}

/**
 * One atomic statement per write (SET-003). With `version >= 1`: `UPDATE ... WHERE version = $v RETURNING`, so of
 * two writers holding the same version exactly one matches. With `version 0` (no row yet): an insert that does
 * nothing on conflict. No row back means the version was stale: VersionConflictError, nothing written.
 */
export async function writeSiteSettings(db: Db, patch: SettingsPatch): Promise<SiteSettings> {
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
