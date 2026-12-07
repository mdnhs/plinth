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

/** `relation does not exist` (42P01): migration `0013` has not run on this database yet. */
export function isUndefinedTable(error: unknown): boolean {
  return hasPgCode(error, "42P01");
}

/** A unique constraint was violated (23505): a slug another post took meanwhile, or a second pin. */
export function isUniqueViolation(error: unknown): boolean {
  return hasPgCode(error, "23505");
}

/** The constraint a unique violation names (`constraint` on the driver error or its `cause`), if any. */
function constraintOf(error: unknown): string | undefined {
  const own = (e: unknown) =>
    e && typeof e === "object" && typeof (e as { constraint?: unknown }).constraint === "string"
      ? (e as { constraint: string }).constraint
      : undefined;
  return own(error) ?? own((error as { cause?: unknown } | null)?.cause);
}

/** A unique violation of the live slug (`blog_post_slug_unique`). */
export function isSlugViolation(error: unknown): boolean {
  return isUniqueViolation(error) && constraintOf(error) === "blog_post_slug_unique";
}

/** A unique violation of the single-pin index (`blog_post_single_pin_idx`): another post took the pin meanwhile. */
export function isPinViolation(error: unknown): boolean {
  return isUniqueViolation(error) && constraintOf(error) === "blog_post_single_pin_idx";
}
