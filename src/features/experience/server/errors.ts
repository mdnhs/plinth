/** No role has this id (404 `not_found`, EXP-020). */
export class ExperienceNotFoundError extends Error {
  constructor(message = "Role not found") {
    super(message);
    this.name = "ExperienceNotFoundError";
  }
}

/** Another role already uses the slug (409 `slug_taken`, EXP-007). */
export class SlugTakenError extends Error {
  constructor(readonly slug: string) {
    super(`The slug "${slug}" is already used by another role`);
    this.name = "SlugTakenError";
  }
}

/** The publish blocking checks failed (400 `validation_failed` with field paths, EXP-004, EXP-006). */
export class ExperienceValidationError extends Error {
  constructor(readonly issues: { path: (string | number)[]; message: string }[]) {
    super("Validation failed");
    this.name = "ExperienceValidationError";
  }
}
