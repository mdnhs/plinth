// Pure and client-safe: the admin GitHub card's input reduction, validation and copy (GHB-042, GHB-043, GHB-045).
import { githubUsername } from "@/features/site-settings/client";
import type { GithubFailureCode, GithubWarning } from "./failure-codes";

const PROFILE_URL = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/?#]*)/i;

/**
 * Reduces a pasted profile link (`https://github.com/<name>`, with or without scheme, `www.`, a further path, query
 * or fragment), a leading `@` and trailing slashes to the bare handle, before validation (GHB-042). Anything else
 * is returned trimmed, so the username rule refuses it.
 */
export function reduceUsernameInput(raw: string): string {
  let value = raw.trim();
  const url = PROFILE_URL.exec(value);
  if (url) value = url[1] ?? "";
  value = value.replace(/\/+$/, "");
  if (value.startsWith("@")) value = value.slice(1);
  return value;
}

/** The username rule of GHB-011 (the site-settings `githubUsername`); empty means "remove the username". */
export function usernameError(value: string): string | undefined {
  if (value === "") return undefined;
  const result = githubUsername.safeParse(value);
  return result.success
    ? undefined
    : (result.error.issues[0]?.message ?? "Not a valid GitHub username");
}

/** The token rule of GHB-031 (20–255 characters, no whitespace); empty means "keep the saved token". */
export function tokenError(value: string): string | undefined {
  if (value === "") return undefined;
  return /^\S{20,255}$/.test(value)
    ? undefined
    : "Paste the whole token: 20 to 255 characters, no spaces.";
}

const UNREACHABLE = "Couldn't reach GitHub. Try again in a moment.";

const resetTime = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

/** One readable sentence per failure code (GHB-045); never GitHub's own text. */
export function failureMessage(code: GithubFailureCode, resetAt?: Date): string {
  switch (code) {
    case "bad_credentials":
      return "GitHub rejected the token. It may have expired or been revoked.";
    case "user_not_found":
      return "No GitHub user with that username.";
    case "rate_limited":
      return resetAt
        ? `GitHub is rate-limiting requests. Try again after ${resetTime.format(resetAt).replace(/\s/gu, " ")}.`
        : "GitHub is rate-limiting requests. Try again in a moment.";
    case "forbidden":
      return "The token is not allowed to read this profile.";
    case "github_unavailable":
    case "network":
    case "bad_response":
      return UNREACHABLE;
    case "token_unreadable":
      return "Re-enter the token.";
    case "not_configured":
      return "Save a username and an access token first.";
    case "invalid_username":
      // As the field error of GHB-042, word for word.
      return "Not a valid GitHub username";
  }
}

/** The advice shown after a successful fetch with a token that should be replaced (GHB-013, OD-262, OD-275). */
export function warningMessage(warning: GithubWarning): string {
  switch (warning) {
    case "broad_scopes":
      return "This token has write or admin scopes. Replace it with a fine-grained read-only token.";
    case "not_fine_grained":
      return "This is not a fine-grained token. Replace it with a fine-grained read-only token.";
  }
}
