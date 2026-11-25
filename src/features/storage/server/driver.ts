export type PresignPutInput = { key: string; contentType: string; maxBytes: number };
export type PresignedPut = { url: string; headers: Record<string, string> };

/** Why a storage test failed; never contains credentials. */
export type StorageTestFailure = "bad_credentials" | "bucket_not_found" | "network";
export type StorageTestResult = { ok: true } | { ok: false; reason: StorageTestFailure };

/** Object storage seam (MED-001); R2 in production, an in-memory fake in tests. */
export interface StorageDriver {
  presignPut(input: PresignPutInput): Promise<PresignedPut>;
  get(key: string): Promise<{ body: Uint8Array; contentType: string } | null>;
  put(key: string, body: Uint8Array, contentType: string): Promise<void>;
  delete(key: string): Promise<void>;
  publicUrl(key: string): string;
  /** Never throws: maps every failure to a reason. */
  test(): Promise<StorageTestResult>;
}

export { StorageNotConfiguredError } from "@/server/errors";
