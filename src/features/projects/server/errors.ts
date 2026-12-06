/** No project has this id (404 `not_found`). */
export class ProjectNotFoundError extends Error {
  constructor(message = "Project not found") {
    super(message);
    this.name = "ProjectNotFoundError";
  }
}

/** Another project already uses the slug as its live slug (409 `slug_taken`, PRJ-008). */
export class ProjectSlugTakenError extends Error {
  constructor(readonly slug: string) {
    super(`The slug "${slug}" is already used by another project`);
    this.name = "ProjectSlugTakenError";
  }
}

/** Validation or the publish blocking checks failed (400 `validation_failed` with field paths, PRJ-004, PRJ-006). */
export class ProjectValidationError extends Error {
  constructor(readonly issues: { path: (string | number)[]; message: string }[]) {
    super("Validation failed");
    this.name = "ProjectValidationError";
  }
}
