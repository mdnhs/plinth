/** A field problem with its path, as the 400 `validation_failed` answer lists them (PGS-006). */
export type PagesIssue = { path: (string | number)[]; message: string };

/**
 * Why a write changed nothing (service results carry one of these instead of throwing):
 * - `validation_failed` (400, with `issues`),
 * - `not_found` (404: the "In Google" switch of a page that has no row yet),
 * - `version_conflict` (409: a stale page or footer version).
 */
export type PagesFailure = ValidationFailed | NotFound | VersionConflict;
export type ValidationFailed = { ok: false; code: "validation_failed"; issues: PagesIssue[] };
export type NotFound = { ok: false; code: "not_found" };
export type VersionConflict = { ok: false; code: "version_conflict" };

export const notFound: NotFound = { ok: false, code: "not_found" };
export const versionConflict: VersionConflict = { ok: false, code: "version_conflict" };

/** True when the error, or the driver error it wraps (`cause`), has the Postgres SQLSTATE `code`. */
function hasPgCode(error: unknown, code: string): boolean {
  if (!error || typeof error !== "object") return false;
  const record = error as { code?: unknown; cause?: unknown };
  if (record.code === code) return true;
  return Boolean(
    record.cause &&
    typeof record.cause === "object" &&
    (record.cause as { code?: unknown }).code === code,
  );
}

/** `relation does not exist` (42P01): the Pages migration has not run on this database yet. */
export function isUndefinedTable(error: unknown): boolean {
  return hasPgCode(error, "42P01");
}
