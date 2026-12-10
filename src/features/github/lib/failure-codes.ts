// Pure and client-safe: the admin card (Task 4) maps these codes to readable sentences (GHB-045).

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
export const GITHUB_WARNINGS = ["broad_scopes", "not_fine_grained"] as const;

export type GithubWarning = (typeof GITHUB_WARNINGS)[number];

export function isGithubFailureCode(value: unknown): value is GithubFailureCode {
  return (GITHUB_FAILURE_CODES as readonly unknown[]).includes(value);
}
