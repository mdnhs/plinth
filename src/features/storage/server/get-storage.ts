import { getSiteSettings, type SiteSettings } from "@/features/site-settings";
import { readSecret } from "@/server/secrets-store";
import { StorageNotConfiguredError, type StorageDriver } from "./driver";
import { createR2Driver } from "./r2-driver";

export const R2_SECRET_KEY = "storage.r2.secretAccessKey";

export type GetStorageDeps = {
  getSettings?: () => Promise<SiteSettings>;
  readSecret?: (key: string) => Promise<string | null>;
};

/** Builds the R2 driver from settings plus the decrypted secret; any missing piece throws (MED-002). */
export async function getStorage(deps: GetStorageDeps = {}): Promise<StorageDriver> {
  const settings = await (deps.getSettings ?? getSiteSettings)();
  const { accountId, bucket, accessKeyId, publicBaseUrl } = settings.storage;
  const secretAccessKey = await (deps.readSecret ?? ((k) => readSecret(k)))(R2_SECRET_KEY);
  if (!accountId || !bucket || !accessKeyId || !publicBaseUrl || !secretAccessKey) {
    throw new StorageNotConfiguredError();
  }
  return createR2Driver({ accountId, bucket, accessKeyId, publicBaseUrl, secretAccessKey });
}
