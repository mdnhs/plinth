import { afterEach, describe, expect, it, vi } from "vitest";
import {
  CONTRIBUTIONS_QUERY,
  GITHUB_GRAPHQL_URL,
  GITHUB_MAX_BODY_BYTES,
  fetchContributionCalendar,
} from "../server/client";
import { FIGMA_LOGIN, FIGMA_TOTAL, figmaResponse } from "./support/figma-calendar";
import { SENTINEL_TOKEN, githubFetch, jsonResponse, textResponse } from "./support/github-fetch";

const NOW = new Date("2026-12-10T08:00:00Z");
const login = FIGMA_LOGIN;
const token = SENTINEL_TOKEN;

function run(fetch: typeof globalThis.fetch, input: { login?: string; token?: string } = {}) {
  return fetchContributionCalendar(
    { login: input.login ?? login, token: input.token ?? token },
    { fetch, now: () => NOW },
  );
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("the request", () => {
  it("[GHB-010] one POST to the constant GraphQL URL with the fixed headers, options and body", async () => {
    const timeout = vi.spyOn(AbortSignal, "timeout");
    const fetch = githubFetch(jsonResponse(figmaResponse()));
    const result = await run(fetch);
    expect(result.ok).toBe(true);
    expect(fetch).toHaveBeenCalledTimes(1);
    const [url, init] = fetch.mock.calls[0]!;
    expect(GITHUB_GRAPHQL_URL).toBe("https://api.github.com/graphql");
    expect(url).toBe(GITHUB_GRAPHQL_URL);
    expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" });
    expect(init!.headers).toEqual({
      Authorization: `bearer ${token}`,
      "Content-Type": "application/json",
      "User-Agent": "plinth-portfolio",
    });
    expect(timeout).toHaveBeenCalledWith(10_000);
    expect(init!.signal).toBeInstanceOf(AbortSignal);
    expect(JSON.parse(String(init!.body))).toEqual({
      query: CONTRIBUTIONS_QUERY,
      variables: { login },
    });
  });

  it("[GHB-010] the query is a constant that takes the login only as the $login variable", () => {
    expect(CONTRIBUTIONS_QUERY).toContain("$login: String!");
    expect(CONTRIBUTIONS_QUERY).toContain("user(login: $login)");
    expect(CONTRIBUTIONS_QUERY).not.toContain("restrictedContributionsCount");
    expect(fetchContributionCalendar.length).toBeLessThanOrEqual(2);
  });

  it("[GHB-010] a successful answer is the normalised calendar", async () => {
    const result = await run(githubFetch(jsonResponse(figmaResponse())));
    expect(result.ok && result.calendar.total).toBe(FIGMA_TOTAL);
    expect(result.ok && result.calendar.username).toBe(login);
    expect(result.ok && result.calendar.weeks).toHaveLength(53);
  });

  it("[GHB-010] a body over 1 MB is bad_response, by the declared length", async () => {
    const big = textResponse("{}", {
      headers: { "content-length": String(GITHUB_MAX_BODY_BYTES + 1) },
    });
    expect(await run(githubFetch(big))).toEqual({ ok: false, code: "bad_response", status: 200 });
  });

  it("[GHB-010] a streamed body over 1 MB without a declared length is bad_response", async () => {
    const chunk = new Uint8Array(64 * 1024).fill(0x20);
    let sent = 0;
    const stream = new ReadableStream<Uint8Array>({
      pull(controller) {
        if (sent > GITHUB_MAX_BODY_BYTES + chunk.length) controller.close();
        else {
          sent += chunk.length;
          controller.enqueue(chunk);
        }
      },
    });
    const fetch = githubFetch(() => new Response(stream, { status: 200 }));
    expect(await run(fetch)).toEqual({ ok: false, code: "bad_response", status: 200 });
  });
});

describe("username injection", () => {
  const refused = [
    'a") { viewer { login } }',
    "a\nb",
    'a"b',
    "../x",
    "a b",
    "",
    "a".repeat(40),
    "-abc",
    "abc-",
    "a--b",
    "https://github.com/alexrivera",
    "@alexrivera",
  ];
  for (const bad of refused) {
    it(`[GHB-011] ${JSON.stringify(bad)} is refused as invalid_username with no request`, async () => {
      const fetch = githubFetch(jsonResponse(figmaResponse()));
      expect(await run(fetch, { login: bad })).toEqual({ ok: false, code: "invalid_username" });
      expect(fetch).not.toHaveBeenCalled();
    });
  }

  it("[GHB-011] the longest valid login (39 characters) is sent as the variable", async () => {
    const fetch = githubFetch(jsonResponse(figmaResponse()));
    const long = `a${"-b".repeat(19)}`;
    expect(long).toHaveLength(39);
    await run(fetch, { login: long });
    expect(JSON.parse(String(fetch.mock.calls[0]![1]!.body)).variables).toEqual({ login: long });
  });
});

describe("failure mapping", () => {
  it("[GHB-012] HTTP 401 is bad_credentials", async () => {
    const fetch = githubFetch(jsonResponse({ message: "Bad credentials" }, { status: 401 }));
    expect(await run(fetch)).toEqual({ ok: false, code: "bad_credentials", status: 401 });
  });

  it("[GHB-012] a GraphQL NOT_FOUND error is user_not_found", async () => {
    const body = {
      data: { user: null },
      errors: [{ type: "NOT_FOUND", path: ["user"], message: "Could not resolve to a User" }],
    };
    expect(await run(githubFetch(jsonResponse(body)))).toEqual({
      ok: false,
      code: "user_not_found",
      status: 200,
    });
  });

  it("[GHB-012] user: null without errors is user_not_found", async () => {
    expect(await run(githubFetch(jsonResponse({ data: { user: null } })))).toEqual({
      ok: false,
      code: "user_not_found",
      status: 200,
    });
  });

  it("[GHB-012] 403 with x-ratelimit-remaining 0 is rate_limited with the reset time", async () => {
    const reset = Math.floor(NOW.getTime() / 1000) + 900;
    const fetch = githubFetch(
      jsonResponse(
        { message: "API rate limit exceeded" },
        {
          status: 403,
          headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) },
        },
      ),
    );
    expect(await run(fetch)).toEqual({
      ok: false,
      code: "rate_limited",
      status: 403,
      resetAt: new Date(reset * 1000),
    });
  });

  it("[GHB-012] an absurd reset from any header is clamped to one hour from now", async () => {
    const hour = new Date(NOW.getTime() + 3_600_000);
    const absurd: Record<string, string>[] = [
      { "retry-after": "999999999" },
      { "retry-after": "Fri, 01 Jan 2100 00:00:00 GMT" },
      { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "999999999999" },
    ];
    for (const headers of absurd) {
      const fetch = githubFetch(jsonResponse({ message: "limited" }, { status: 429, headers }));
      expect(await run(fetch)).toEqual({
        ok: false,
        code: "rate_limited",
        status: 429,
        resetAt: hour,
      });
    }
  });

  it("[GHB-012] 429 with retry-after is rate_limited, the reset that many seconds from now", async () => {
    const fetch = githubFetch(
      jsonResponse({ message: "secondary" }, { status: 429, headers: { "retry-after": "120" } }),
    );
    expect(await run(fetch)).toEqual({
      ok: false,
      code: "rate_limited",
      status: 429,
      resetAt: new Date(NOW.getTime() + 120_000),
    });
  });

  it("[GHB-012] 403 with retry-after (secondary limit) is rate_limited", async () => {
    const fetch = githubFetch(
      jsonResponse({ message: "secondary" }, { status: 403, headers: { "retry-after": "60" } }),
    );
    expect(await run(fetch)).toMatchObject({ ok: false, code: "rate_limited", status: 403 });
  });

  it("[GHB-012] a GraphQL RATE_LIMITED error is rate_limited", async () => {
    const reset = Math.floor(NOW.getTime() / 1000) + 60;
    const fetch = githubFetch(
      jsonResponse(
        { errors: [{ type: "RATE_LIMITED", message: "API rate limit exceeded" }] },
        { headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": String(reset) } },
      ),
    );
    expect(await run(fetch)).toEqual({
      ok: false,
      code: "rate_limited",
      status: 200,
      resetAt: new Date(reset * 1000),
    });
  });

  it("[GHB-012] any other 403 is forbidden", async () => {
    const fetch = githubFetch(
      jsonResponse(
        { message: "Resource not accessible" },
        { status: 403, headers: { "x-ratelimit-remaining": "4999" } },
      ),
    );
    expect(await run(fetch)).toEqual({ ok: false, code: "forbidden", status: 403 });
  });

  it("[GHB-012] 5xx is github_unavailable", async () => {
    for (const status of [500, 502, 503]) {
      expect(await run(githubFetch(textResponse("<html>oops</html>", { status })))).toEqual({
        ok: false,
        code: "github_unavailable",
        status,
      });
    }
  });

  it("[GHB-012] a timeout is network", async () => {
    const fetch = githubFetch(
      new DOMException("The operation was aborted due to timeout", "TimeoutError"),
    );
    expect(await run(fetch)).toEqual({ ok: false, code: "network" });
  });

  it("[GHB-012] a DNS or TLS failure is network", async () => {
    const fetch = githubFetch(new TypeError("fetch failed"));
    expect(await run(fetch)).toEqual({ ok: false, code: "network" });
  });

  it("[GHB-012] a redirect (refused by redirect: error) is network", async () => {
    const fetch = githubFetch(new TypeError("unexpected redirect"));
    expect(await run(fetch)).toEqual({ ok: false, code: "network" });
  });

  it("[GHB-012] invalid JSON is bad_response", async () => {
    expect(await run(githubFetch(textResponse("{not json")))).toEqual({
      ok: false,
      code: "bad_response",
      status: 200,
    });
  });

  it("[GHB-012] a schema mismatch is bad_response", async () => {
    const body = {
      data: { user: { contributionsCollection: { contributionCalendar: { weeks: "x" } } } },
    };
    expect(await run(githubFetch(jsonResponse(body)))).toEqual({
      ok: false,
      code: "bad_response",
      status: 200,
    });
  });

  it("[GHB-012] another GraphQL error is bad_response", async () => {
    const body = { errors: [{ type: "INTERNAL", message: "Something went wrong" }] };
    expect(await run(githubFetch(jsonResponse(body)))).toEqual({
      ok: false,
      code: "bad_response",
      status: 200,
    });
  });

  it("[GHB-012] an unexpected status such as 404 is bad_response", async () => {
    expect(await run(githubFetch(textResponse("nope", { status: 404 })))).toEqual({
      ok: false,
      code: "bad_response",
      status: 404,
    });
  });

  it("[GHB-012] a body that breaks off while reading is network", async () => {
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('{"data":'));
        controller.error(new TypeError("terminated"));
      },
    });
    const fetch = githubFetch(() => new Response(stream, { status: 200 }));
    expect(await run(fetch)).toEqual({ ok: false, code: "network" });
  });

  it("[GHB-012] a token that cannot be a header value is bad_credentials with no request", async () => {
    const fetch = githubFetch(jsonResponse(figmaResponse()));
    expect(await run(fetch, { token: "github_pat_abc\r\nX-Evil: 1" })).toEqual({
      ok: false,
      code: "bad_credentials",
    });
    expect(await run(fetch, { token: "" })).toEqual({ ok: false, code: "bad_credentials" });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("token warnings", () => {
  it("[GHB-013] a classic token with broad x-oauth-scopes gets broad_scopes and not_fine_grained", async () => {
    const fetch = githubFetch(
      jsonResponse(figmaResponse(), { headers: { "x-oauth-scopes": "repo, delete_repo" } }),
    );
    const result = await run(fetch, { token: "ghp_0123456789abcdefghijABCDEFGHIJ012345" });
    expect(result.ok).toBe(true);
    expect(result.ok && result.warnings).toEqual(["broad_scopes", "not_fine_grained"]);
  });

  it("[GHB-013] an empty x-oauth-scopes header gives no broad_scopes warning", async () => {
    const fetch = githubFetch(jsonResponse(figmaResponse(), { headers: { "x-oauth-scopes": "" } }));
    const result = await run(fetch, { token: "ghp_0123456789abcdefghijABCDEFGHIJ012345" });
    expect(result.ok && result.warnings).toEqual(["not_fine_grained"]);
  });

  it("[GHB-013] a fine-grained token without the header gets no warning", async () => {
    const result = await run(githubFetch(jsonResponse(figmaResponse())));
    expect(result.ok && result.warnings).toEqual([]);
  });
});
