import "server-only";
import { githubUsername } from "@/features/site-settings";
import { normaliseCalendar } from "../lib/calendar";
import type { GithubCalendar } from "../schemas/github";
import { githubFailure, type GithubFailure, type GithubWarning } from "./errors";

/** The only URL this feature ever fetches (GHB-010). No function takes a URL, host or path. */
export const GITHUB_GRAPHQL_URL = "https://api.github.com/graphql";

/**
 * The one query (GHB-010, GHB-011): the login travels only as `$login`. `totalContributions` is used as returned
 * (private contributions appear only when the owner enables them on GitHub; nothing adds them again).
 */
export const CONTRIBUTIONS_QUERY =
  "query($login: String!) { user(login: $login) { login contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount } } } } } }";

export const GITHUB_TIMEOUT_MS = 10_000;
export const GITHUB_MAX_BODY_BYTES = 1024 * 1024;

const USER_AGENT = "plinth-portfolio";

/** A token can only be sent when it is a plain header value; anything else never reaches `fetch` (GHB-021). */
const TOKEN_SHAPE = /^[\x21-\x7e]{1,255}$/;

export type GithubClientDeps = { fetch?: typeof fetch; now?: () => Date };

export type GithubFetchResult =
  { ok: true; calendar: GithubCalendar; warnings: GithubWarning[] } | GithubFailure;

/**
 * Reads at most `GITHUB_MAX_BODY_BYTES`; `null` when the body is larger or not UTF-8. Cancels are not awaited: a
 * cancel can wait on a stream nobody else reads, and the answer is already known.
 */
async function readCappedBody(response: Response): Promise<string | null> {
  const declared = response.headers.get("content-length");
  if (declared !== null && Number(declared) > GITHUB_MAX_BODY_BYTES) {
    void response.body?.cancel().catch(() => {});
    return null;
  }
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > GITHUB_MAX_BODY_BYTES) {
      void reader.cancel().catch(() => {});
      return null;
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
  }
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return null;
  }
}

/** GitHub's primary window is at most an hour; a later reset from a broken or hostile header is clamped. */
export const GITHUB_MAX_RESET_MS = 60 * 60 * 1000;

/**
 * The reset of a rate limit: `retry-after` (seconds or an HTTP date) first, then `x-ratelimit-reset`, never more
 * than `GITHUB_MAX_RESET_MS` from now, so one bad header cannot block refreshes (the owner's included) for long.
 */
function rateLimitReset(headers: Headers, now: Date): Date | undefined {
  let at: number | undefined;
  const retryAfter = headers.get("retry-after")?.trim();
  if (retryAfter) {
    if (/^\d{1,9}$/.test(retryAfter)) at = now.getTime() + Number(retryAfter) * 1000;
    else if (Number.isFinite(Date.parse(retryAfter))) at = Date.parse(retryAfter);
  }
  const reset = headers.get("x-ratelimit-reset")?.trim();
  if (at === undefined && reset && /^\d{1,12}$/.test(reset)) at = Number(reset) * 1000;
  if (at === undefined) return undefined;
  return new Date(Math.min(at, now.getTime() + GITHUB_MAX_RESET_MS));
}

function graphqlErrorTypes(json: unknown): string[] {
  if (typeof json !== "object" || json === null) return [];
  const errors = (json as { errors?: unknown }).errors;
  if (!Array.isArray(errors)) return [];
  return errors.map((error) =>
    typeof error === "object" && error !== null && typeof error.type === "string" ? error.type : "",
  );
}

function userIsNull(json: unknown): boolean {
  if (typeof json !== "object" || json === null) return false;
  const data = (json as { data?: unknown }).data;
  return typeof data === "object" && data !== null && (data as { user?: unknown }).user === null;
}

function warningsFor(token: string, headers: Headers): GithubWarning[] {
  const warnings: GithubWarning[] = [];
  if ((headers.get("x-oauth-scopes") ?? "").trim() !== "") warnings.push("broad_scopes");
  if (!token.startsWith("github_pat_")) warnings.push("not_fine_grained");
  return warnings;
}

/**
 * Fetches the contribution calendar of `login` (GHB-010..GHB-013). Never throws and never logs: every failure is
 * a `{ ok: false, code, status?, resetAt? }` with no GitHub text, header or token in it (GHB-021).
 */
export async function fetchContributionCalendar(
  input: { login: string; token: string },
  deps: GithubClientDeps = {},
): Promise<GithubFetchResult> {
  const { login, token } = input;
  if (!githubUsername.safeParse(login).success) return githubFailure("invalid_username");
  if (!TOKEN_SHAPE.test(token)) return githubFailure("bad_credentials");
  const doFetch = deps.fetch ?? globalThis.fetch;
  const now = deps.now ?? (() => new Date());

  let response: Response;
  try {
    response = await doFetch(GITHUB_GRAPHQL_URL, {
      method: "POST",
      headers: {
        Authorization: `bearer ${token}`,
        "Content-Type": "application/json",
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify({ query: CONTRIBUTIONS_QUERY, variables: { login } }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
  } catch {
    return githubFailure("network");
  }

  const { status, headers } = response;
  if (!response.ok) {
    void response.body?.cancel().catch(() => {});
    if (status === 401) return githubFailure("bad_credentials", { status });
    if (status === 403 || status === 429) {
      const limited =
        status === 429 ||
        headers.get("x-ratelimit-remaining")?.trim() === "0" ||
        headers.has("retry-after");
      if (limited)
        return githubFailure("rate_limited", { status, resetAt: rateLimitReset(headers, now()) });
      return githubFailure("forbidden", { status });
    }
    if (status >= 500) return githubFailure("github_unavailable", { status });
    return githubFailure("bad_response", { status });
  }

  let text: string | null;
  try {
    text = await readCappedBody(response);
  } catch {
    return githubFailure("network");
  }
  if (text === null) return githubFailure("bad_response", { status });

  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return githubFailure("bad_response", { status });
  }

  const errorTypes = graphqlErrorTypes(json);
  if (errorTypes.includes("RATE_LIMITED"))
    return githubFailure("rate_limited", { status, resetAt: rateLimitReset(headers, now()) });
  if (errorTypes.includes("NOT_FOUND") || userIsNull(json))
    return githubFailure("user_not_found", { status });
  if (errorTypes.length > 0) return githubFailure("bad_response", { status });

  let calendar: GithubCalendar;
  try {
    calendar = normaliseCalendar(json, login);
  } catch {
    // CalendarShapeError: the answer is not the documented shape (GHB-002).
    return githubFailure("bad_response", { status });
  }
  return { ok: true, calendar, warnings: warningsFor(token, headers) };
}
