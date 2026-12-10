import { describe, expect, it } from "vitest";
import {
  failureMessage,
  reduceUsernameInput,
  tokenError,
  usernameError,
  warningMessage,
} from "../lib/admin";
import { GITHUB_FAILURE_CODES, GITHUB_WARNINGS } from "../lib/failure-codes";

describe("username paste reduction", () => {
  it("[GHB-042] a pasted profile URL, an @handle and a trailing slash reduce to the bare handle", () => {
    expect(reduceUsernameInput("https://github.com/alexrivera")).toBe("alexrivera");
    expect(reduceUsernameInput("http://www.github.com/alexrivera/")).toBe("alexrivera");
    expect(reduceUsernameInput("github.com/alexrivera/plinth?tab=repos#x")).toBe("alexrivera");
    expect(reduceUsernameInput("@alexrivera")).toBe("alexrivera");
    expect(reduceUsernameInput("  alexrivera/ ")).toBe("alexrivera");
    expect(reduceUsernameInput("alex-rivera")).toBe("alex-rivera");
    expect(reduceUsernameInput("")).toBe("");
    // Only github.com URLs are reduced: anything else stays as typed and fails validation.
    expect(reduceUsernameInput("https://example.com/alexrivera")).toBe(
      "https://example.com/alexrivera",
    );
  });

  it("[GHB-042] the reduced value is then validated with the username rule", () => {
    expect(usernameError(reduceUsernameInput("https://github.com/alexrivera"))).toBeUndefined();
    expect(usernameError(reduceUsernameInput("@alexrivera"))).toBeUndefined();
    expect(usernameError("")).toBeUndefined();
    for (const bad of [
      'a") { viewer { login } }',
      "a b",
      "-alex",
      "alex-",
      "a--b",
      "../x",
      "x".repeat(40),
      reduceUsernameInput("https://example.com/alexrivera"),
    ]) {
      expect(usernameError(bad), bad).toBe("Not a valid GitHub username");
    }
  });

  it("[GHB-031] the card checks the token rule of the save: 20 to 255 characters without whitespace", () => {
    expect(tokenError("")).toBeUndefined();
    expect(tokenError(`github_pat_${"a".repeat(20)}`)).toBeUndefined();
    expect(tokenError("short")).toBeDefined();
    expect(tokenError(`github_pat_ ${"a".repeat(20)}`)).toBeDefined();
    expect(tokenError("a".repeat(256))).toBeDefined();
  });
});

describe("Test connection copy", () => {
  it("[GHB-045] each failure code has one readable sentence, as the spec words them", () => {
    expect(failureMessage("bad_credentials")).toBe(
      "GitHub rejected the token. It may have expired or been revoked.",
    );
    expect(failureMessage("user_not_found")).toBe("No GitHub user with that username.");
    expect(failureMessage("forbidden")).toBe("The token is not allowed to read this profile.");
    for (const code of ["github_unavailable", "network", "bad_response"] as const) {
      expect(failureMessage(code)).toBe("Couldn't reach GitHub. Try again in a moment.");
    }
    expect(failureMessage("token_unreadable")).toBe("Re-enter the token.");
    // The refused username reads exactly as the field error (GHB-042), which has no full stop.
    expect(failureMessage("invalid_username")).toBe(usernameError("a b"));
    for (const code of GITHUB_FAILURE_CODES) {
      const message = failureMessage(code);
      expect(message, code).toMatch(code === "invalid_username" ? /^[A-Z]/ : /^[A-Z].*\.$/);
      expect(message, code).not.toContain("_");
    }
  });

  it("[GHB-045] rate_limited names the reset time when it is known", () => {
    const reset = new Date(2026, 11, 10, 14, 5);
    expect(failureMessage("rate_limited", reset)).toBe(
      "GitHub is rate-limiting requests. Try again after 2:05 PM.",
    );
    expect(failureMessage("rate_limited")).toBe(
      "GitHub is rate-limiting requests. Try again in a moment.",
    );
  });

  it("[GHB-045] each warning has its advice", () => {
    expect(warningMessage("broad_scopes")).toBe(
      "This token has write or admin scopes. Replace it with a fine-grained read-only token.",
    );
    expect(warningMessage("not_fine_grained")).toMatch(/fine-grained/);
    for (const warning of GITHUB_WARNINGS) expect(warningMessage(warning)).toMatch(/\.$/);
  });
});
