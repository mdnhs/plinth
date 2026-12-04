import { cacheLife, cacheTag } from "next/cache";
import { cacheTags, commitAndRevalidate } from "@/server/cache";
import { getDb, type Db } from "@/server/db/client";
import type { KeySource } from "@/server/crypto/secrets";
import {
  deleteSecret,
  saveSecret,
  secretStatusFor,
  type SecretStatus,
} from "@/server/secrets-store";
import {
  secretKeys,
  type SecretKey,
  type SettingsPatch,
  type SiteSettings,
} from "../schemas/settings";
import { readSiteSettings, writeSiteSettings, writeStorageCheck } from "./queries";

/**
 * Cached public read (SET-002): a thin 'use cache' wrapper over `readSiteSettings`, tagged `site-settings` and kept
 * until a write revalidates the tag. It takes no arguments, so there is one cache entry.
 */
export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(cacheTags.siteSettings);
  cacheLife("max");
  return readSiteSettings(getDb());
}

export type SettingsServiceDeps = { db?: Db; keySource?: KeySource };

/**
 * Versioned update (SET-003, SET-004): throws VersionConflictError on a stale version (nothing written, nothing
 * revalidated); on success resolves only after `site-settings` was revalidated (PLT-015), else RevalidateFailedError.
 */
export async function updateSiteSettings(
  patch: SettingsPatch,
  deps: SettingsServiceDeps = {},
): Promise<SiteSettings> {
  return commitAndRevalidate([cacheTags.siteSettings], () =>
    writeSiteSettings(deps.db ?? getDb(), patch),
  );
}

/** Status of every allow-listed secret, never a value (SET-007, PLT-014). */
export function listSecretStatus(deps: SettingsServiceDeps = {}): Promise<SecretStatus[]> {
  return secretStatusFor(secretKeys, deps);
}

export async function putSecret(
  key: SecretKey,
  value: string,
  deps: SettingsServiceDeps = {},
): Promise<SecretStatus> {
  const saved = await saveSecret(key, value, deps);
  if (key === "storage.r2.secretAccessKey" && deps.db) {
    await writeStorageCheck(deps.db, null, null);
  }
  return saved;
}

export async function removeSecret(
  key: SecretKey,
  deps: SettingsServiceDeps = {},
): Promise<SecretStatus> {
  await deleteSecret(key, deps);
  if (key === "storage.r2.secretAccessKey" && deps.db) {
    await writeStorageCheck(deps.db, null, null);
  }
  return { key, configured: false, updatedAt: null };
}
