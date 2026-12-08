/** A field problem with its path, as the 400 `validation_failed` answer lists them (TST-006). */
export type TestimonialIssue = { path: (string | number)[]; message: string };

/**
 * Why a write changed nothing. Service results carry one of these instead of throwing:
 * - `validation_failed` (400, with `issues`, TST-006),
 * - `not_found` (404),
 * - `version_conflict` (409: a stale row or order version, TST-004, TST-005, TST-007),
 * - `order_mismatch` (409: a reorder whose ids are not the current set exactly once, TST-007).
 */
export type TestimonialFailure = ValidationFailed | NotFound | VersionConflict | OrderMismatch;
export type ValidationFailed = {
  ok: false;
  code: "validation_failed";
  issues: TestimonialIssue[];
};
export type NotFound = { ok: false; code: "not_found" };
export type VersionConflict = { ok: false; code: "version_conflict" };
export type OrderMismatch = { ok: false; code: "order_mismatch" };

export const notFound: NotFound = { ok: false, code: "not_found" };
export const versionConflict: VersionConflict = { ok: false, code: "version_conflict" };
export const orderMismatch: OrderMismatch = { ok: false, code: "order_mismatch" };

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

/** `relation does not exist` (42P01): the testimonials migration has not run on this database yet. */
export function isUndefinedTable(error: unknown): boolean {
  return hasPgCode(error, "42P01");
}
