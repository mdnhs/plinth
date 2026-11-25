/** Optimistic concurrency: the client's `version` is stale, so nothing was written (409 `version_conflict`). */
export class VersionConflictError extends Error {
  constructor(message = "Version conflict") {
    super(message);
    this.name = "VersionConflictError";
  }
}

/** Storage settings or the R2 secret are incomplete (409 `storage_not_configured`); nothing was written. */
export class StorageNotConfiguredError extends Error {
  constructor(
    message = "Storage is not configured. Set the R2 account, bucket, keys and public URL in settings.",
  ) {
    super(message);
    this.name = "StorageNotConfiguredError";
  }
}
