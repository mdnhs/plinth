/** A field problem with its path, as the 400 `validation_failed` answer lists them (MSG-004). */
export type MessagesIssue = { path: (string | number)[]; message: string };

/**
 * Why a write changed nothing (service results carry one of these instead of throwing):
 * - `validation_failed` (400, with `issues`; never the submitted values),
 * - `not_found` (404: unknown or soft-deleted message),
 * - `version_conflict` (409: a stale message or settings version; nothing written),
 * - `restore_expired` (the message was deleted more than 10 minutes ago, MSG-007; the route answers 404).
 */
export type ValidationFailed = { ok: false; code: "validation_failed"; issues: MessagesIssue[] };
export type NotFound = { ok: false; code: "not_found" };
export type VersionConflict = { ok: false; code: "version_conflict" };
export type RestoreExpired = { ok: false; code: "restore_expired" };
export type MessagesFailure = ValidationFailed | NotFound | VersionConflict | RestoreExpired;

export const notFound: NotFound = { ok: false, code: "not_found" };
export const versionConflict: VersionConflict = { ok: false, code: "version_conflict" };
export const restoreExpired: RestoreExpired = { ok: false, code: "restore_expired" };

/** The Postgres SQLSTATE of the error or of the driver error it wraps (`cause`). */
export function pgCode(error: unknown): string | undefined {
  const code = (value: unknown) =>
    value && typeof value === "object" && typeof (value as { code?: unknown }).code === "string"
      ? (value as { code: string }).code
      : undefined;
  return code(error) ?? code((error as { cause?: unknown } | null)?.cause);
}

/** `relation does not exist` (42P01): the messages migration has not run on this database yet. */
export function isUndefinedTable(error: unknown): boolean {
  return pgCode(error) === "42P01";
}

/**
 * A database failure while storing or reading visitor text, without the driver error: a Postgres error can carry
 * the failing row's values (`detail`, `where`), so the original never reaches a log line (MSG-012). Only the
 * SQLSTATE is kept.
 */
export class MessagesStoreError extends Error {
  constructor(
    readonly operation: string,
    readonly sqlState: string | undefined,
  ) {
    super(`messages ${operation} failed${sqlState ? ` (${sqlState})` : ""}`);
    this.name = "MessagesStoreError";
  }
}
