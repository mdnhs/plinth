/** A field problem with its path, as the 400 `validation_failed` answer lists them (BLG-009). */
export type BlogIssue = { path: (string | number)[]; message: string };

/**
 * Why a write changed nothing (service results carry one of these instead of throwing):
 * - `validation_failed` (400, with `issues`: field limits, the publish blocking checks, schedule bounds),
 * - `not_found` (404: an unknown post),
 * - `version_conflict` (409: a stale `version`; nothing written),
 * - `slug_taken` (409 at `slug`: publish or schedule of a slug another post uses, BLG-010; a draft save never
 *   refuses a slug),
 * - `already_published` (409: scheduling or unscheduling a post that is already public, BLG-006).
 */
export type BlogFailure =
  ValidationFailed | NotFound | VersionConflict | SlugTaken | AlreadyPublished;
export type ValidationFailed = { ok: false; code: "validation_failed"; issues: BlogIssue[] };
export type NotFound = { ok: false; code: "not_found" };
export type VersionConflict = { ok: false; code: "version_conflict" };
export type SlugTaken = { ok: false; code: "slug_taken"; issues: BlogIssue[] };
export type AlreadyPublished = { ok: false; code: "already_published" };

export const notFound: NotFound = { ok: false, code: "not_found" };
export const versionConflict: VersionConflict = { ok: false, code: "version_conflict" };
export const alreadyPublished: AlreadyPublished = { ok: false, code: "already_published" };
export const slugTaken = (slug: string): SlugTaken => ({
  ok: false,
  code: "slug_taken",
  issues: [{ path: ["slug"], message: `The slug "${slug}" is already used by another post` }],
});
export const validationFailed = (issues: BlogIssue[]): ValidationFailed => ({
  ok: false,
  code: "validation_failed",
  issues,
});

/** Thrown inside a transaction to roll it back with a failure result (caught by the service). */
export class BlogWriteError extends Error {
  constructor(readonly failure: BlogFailure) {
    super(failure.code);
    this.name = "BlogWriteError";
  }
}
