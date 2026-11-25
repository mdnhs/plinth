import { readSiteSettings, type SiteSettings } from "@/features/site-settings";
import { getDb, type Db } from "@/server/db/client";
import { ReenterRequiredError } from "@/server/crypto/secrets";
import { readSecret } from "@/server/secrets-store";
import { StorageNotConfiguredError, type StorageDriver } from "./driver";
import { createR2Driver, type R2Config } from "./r2-driver";

export const R2_SECRET_KEY = "storage.r2.secretAccessKey";

export type GetStorageDeps = {
  /** Database for the default uncached settings read (tests pass the test branch). */
  db?: Db;
  getSettings?: () => Promise<SiteSettings>;
  readSecret?: (key: string) => Promise<string | null>;
  /** Tests wrap the R2 driver with a stubbed S3 client. */
  createDriver?: (config: R2Config) => StorageDriver;
};

/**
 * Builds the R2 driver from settings plus the decrypted secret; any missing piece throws (MED-002). The settings are
 * read uncached, like the secret: the cached `getSiteSettings` can be stale on another warm instance, which would
 * pair an old bucket or access key id with the new secret.
 */
export async function getStorage(deps: GetStorageDeps = {}): Promise<StorageDriver> {
  const settings = await (deps.getSettings ?? (() => readSiteSettings(deps.db ?? getDb())))();
  const { accountId, bucket, accessKeyId, publicBaseUrl } = settings.storage;
  let secretAccessKey: string | null;
  try {
    secretAccessKey = await (deps.readSecret ?? ((k) => readSecret(k)))(R2_SECRET_KEY);
  } catch (error) {
    if (error instanceof ReenterRequiredError) {
      throw new StorageNotConfiguredError(
        "The stored R2 secret access key cannot be read. Enter the secret access key again in settings.",
      );
    }
    throw error;
  }
  if (!accountId || !bucket || !accessKeyId || !publicBaseUrl || !secretAccessKey) {
    throw new StorageNotConfiguredError();
  }
  return (deps.createDriver ?? createR2Driver)({
    accountId,
    bucket,
    accessKeyId,
    publicBaseUrl,
    secretAccessKey,
  });
}
