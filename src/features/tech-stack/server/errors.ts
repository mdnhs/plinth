/** A field problem with its path, as the 400 `validation_failed` answer lists them (TEC-006). */
export type TechStackIssue = { path: (string | number)[]; message: string };

/**
 * Why a write changed nothing (service results carry one of these instead of throwing):
 * - `validation_failed` (400, with `issues`),
 * - `not_found` (404: an unknown technology or group),
 * - `version_conflict` (409: a stale technology, group, group order or settings version),
 * - `order_mismatch` (409: a reorder whose ids are not the current set exactly once, TEC-009),
 * - `name_taken` (409: a group with this name exists, case-insensitively, TEC-006, OD-180).
 */
export type TechStackFailure =
  ValidationFailed | NotFound | VersionConflict | OrderMismatch | NameTaken;
export type ValidationFailed = { ok: false; code: "validation_failed"; issues: TechStackIssue[] };
export type NotFound = { ok: false; code: "not_found" };
export type VersionConflict = { ok: false; code: "version_conflict" };
export type OrderMismatch = { ok: false; code: "order_mismatch" };
export type NameTaken = { ok: false; code: "name_taken"; issues: TechStackIssue[] };

export const notFound: NotFound = { ok: false, code: "not_found" };
export const versionConflict: VersionConflict = { ok: false, code: "version_conflict" };
export const orderMismatch: OrderMismatch = { ok: false, code: "order_mismatch" };
export const nameTaken: NameTaken = {
  ok: false,
  code: "name_taken",
  issues: [{ path: ["name"], message: "A group with this name already exists." }],
};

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

/** `relation does not exist` (42P01): migration `0012` has not run on this database yet. */
export function isUndefinedTable(error: unknown): boolean {
  return hasPgCode(error, "42P01");
}

/** `unique_violation` (23505): here only the case-insensitive group name index (OD-180). */
export function isUniqueViolation(error: unknown): boolean {
  return hasPgCode(error, "23505");
}
