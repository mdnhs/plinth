/** Optimistic concurrency: the client's `version` is stale, so nothing was written (409 `version_conflict`). */
export class VersionConflictError extends Error {
  constructor(message = "Version conflict") {
    super(message);
    this.name = "VersionConflictError";
  }
}
