type ApiIssue = { path?: unknown; message?: unknown };
type ApiErrorPayload = { error?: { code?: unknown; message?: unknown; issues?: unknown } };

/**
 * Maps a 400 `validation_failed` API error body to `{ [dottedPath]: message }`, keeping the first message per
 * field (ADM-063, ADM-065). Non-validation or malformed payloads yield `{}`.
 */
export function apiErrorToFieldErrors(body: unknown): Record<string, string> {
  if (!body || typeof body !== "object") return {};
  const error = (body as ApiErrorPayload).error;
  if (!error || typeof error !== "object" || error.code !== "validation_failed") return {};
  if (!Array.isArray(error.issues)) return {};

  const out: Record<string, string> = {};
  for (const raw of error.issues as ApiIssue[]) {
    if (!raw || typeof raw !== "object") continue;
    if (!Array.isArray(raw.path) || typeof raw.message !== "string") continue;
    if (!raw.path.every((p) => typeof p === "string" || typeof p === "number")) continue;
    const key = raw.path.map(String).join(".");
    if (!(key in out)) out[key] = raw.message;
  }
  return out;
}

/** Summary banner copy for invalid admin forms (ADM-063); `null` when there are no errors. */
export function validationSummary(fieldErrors: Record<string, string>): string | null {
  const count = Object.keys(fieldErrors).length;
  if (count === 0) return null;
  return count === 1
    ? "1 field needs attention before you can save."
    : `${count} fields need attention before you can save.`;
}

