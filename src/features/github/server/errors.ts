import "server-only";
import type { GithubFailureCode } from "../lib/failure-codes";

// The code list is pure and client-safe (lib/failure-codes.ts); re-exported here for server modules.
export {
  GITHUB_FAILURE_CODES,
  GITHUB_WARNINGS,
  isGithubFailureCode,
  type GithubFailureCode,
  type GithubWarning,
} from "../lib/failure-codes";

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
