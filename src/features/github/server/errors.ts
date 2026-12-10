import "server-only";

/** Every way a GitHub refresh can fail (GHB-012, GHB-023); stored in `last_error_code`, never with GitHub text. */
export const GITHUB_FAILURE_CODES = [
  "not_configured",
  "invalid_username",
  "bad_credentials",
  "user_not_found",
  "rate_limited",
  "forbidden",
  "github_unavailable",
  "network",
  "bad_response",
  "token_unreadable",
] as const;

export type GithubFailureCode = (typeof GITHUB_FAILURE_CODES)[number];

/** Advice attached to an otherwise successful fetch (GHB-013, OD-275). */
export type GithubWarning = "broad_scopes" | "not_fine_grained";

/**
 * A client failure: a code, the HTTP status when there was one and the rate-limit reset. Deliberately nothing
 * else: no message, no header, no body, so the token and GitHub's text cannot travel with it (GHB-021).
 */
export type GithubFailure = {
  ok: false;
  code: GithubFailureCode;
  status?: number;
  resetAt?: Date;
};

export function githubFailure(
  code: GithubFailureCode,
  extra: { status?: number; resetAt?: Date } = {},
): GithubFailure {
  const failure: GithubFailure = { ok: false, code };
  if (extra.status !== undefined) failure.status = extra.status;
  if (extra.resetAt !== undefined) failure.resetAt = extra.resetAt;
  return failure;
}

export function isGithubFailureCode(value: unknown): value is GithubFailureCode {
  return (GITHUB_FAILURE_CODES as readonly unknown[]).includes(value);
}
