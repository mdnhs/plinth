import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { inspect } from "node:util";
import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchContributionCalendar } from "../server/client";
import { FIGMA_LOGIN, figmaResponse } from "./support/figma-calendar";
import {
  SENTINEL_TOKEN,
  githubFetch,
  jsonResponse,
  textResponse,
  type FetchReply,
} from "./support/github-fetch";

const echo = `bearer ${SENTINEL_TOKEN}`;

/** Every GHB-012 path, each answering with text that repeats the token and the Authorization header. */
const paths: [string, () => FetchReply][] = [
  ["401", () => jsonResponse({ message: echo }, { status: 401, headers: { "x-echo": echo } })],
  [
    "403 rate limit",
    () =>
      jsonResponse(
        { message: echo },
        { status: 403, headers: { "x-ratelimit-remaining": "0", "x-ratelimit-reset": "1" } },
      ),
  ],
  [
    "429 retry-after",
    () => jsonResponse({ message: echo }, { status: 429, headers: { "retry-after": "5" } }),
  ],
  ["403 forbidden", () => jsonResponse({ message: echo }, { status: 403 })],
  ["500", () => textResponse(`<pre>${echo}</pre>`, { status: 500 })],
  ["404", () => textResponse(echo, { status: 404 })],
  [
    "NOT_FOUND",
    () => jsonResponse({ data: { user: null }, errors: [{ type: "NOT_FOUND", message: echo }] }),
  ],
  ["RATE_LIMITED", () => jsonResponse({ errors: [{ type: "RATE_LIMITED", message: echo }] })],
  ["other GraphQL error", () => jsonResponse({ errors: [{ type: "X", message: echo }] })],
  ["invalid JSON", () => textResponse(`{${echo}`)],
  ["schema drift", () => jsonResponse({ data: { user: { login: echo } } })],
  [
    "oversize",
    () => textResponse(echo, { headers: { "content-length": String(10 * 1024 * 1024) } }),
  ],
  [
    "network error carrying the header",
    () => new TypeError(`fetch failed: Authorization: ${echo}`),
  ],
  ["timeout", () => new DOMException(`timeout ${echo}`, "TimeoutError")],
  [
    "success with scopes",
    () =>
      jsonResponse(figmaResponse(), { headers: { "x-oauth-scopes": `repo ${SENTINEL_TOKEN}` } }),
  ],
];

const consoleMethods = ["log", "info", "warn", "error", "debug", "trace"] as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe("token secrecy in the client", () => {
  for (const [name, reply] of paths) {
    it(`[GHB-021] ${name}: the token is in no log line, result or thrown value`, async () => {
      const spies = consoleMethods.map((method) =>
        vi.spyOn(console, method).mockImplementation(() => {}),
      );
      const fetch = githubFetch(reply());
      let outcome: unknown;
      try {
        outcome = await fetchContributionCalendar(
          { login: FIGMA_LOGIN, token: SENTINEL_TOKEN },
          { fetch },
        );
      } catch (error) {
        outcome = error;
      }
      expect(fetch).toHaveBeenCalledTimes(1);
      for (const text of [
        JSON.stringify(outcome),
        String(outcome),
        inspect(outcome, { depth: 10 }),
      ]) {
        expect(text).not.toContain(SENTINEL_TOKEN);
        expect(text.toLowerCase()).not.toContain("bearer");
      }
      for (const spy of spies) expect(spy).not.toHaveBeenCalled();
    });
  }

  it("[GHB-021] a token that is not a header value is refused without a call, a log or an echo", async () => {
    const spies = consoleMethods.map((method) =>
      vi.spyOn(console, method).mockImplementation(() => {}),
    );
    const fetch = githubFetch(jsonResponse(figmaResponse()));
    const bad = `${SENTINEL_TOKEN}\n`;
    const outcome = await fetchContributionCalendar({ login: FIGMA_LOGIN, token: bad }, { fetch });
    expect(fetch).not.toHaveBeenCalled();
    expect(inspect(outcome)).not.toContain(SENTINEL_TOKEN);
    for (const spy of spies) expect(spy).not.toHaveBeenCalled();
  });
});

describe("server-only boundary", () => {
  it("[GHB-022] every server module that reads the token or calls the client starts with import 'server-only'", () => {
    const dir = join(process.cwd(), "src/features/github/server");
    const files = readdirSync(dir).filter((file) => file.endsWith(".ts"));
    expect(files).toEqual(
      expect.arrayContaining(["client.ts", "refresh.ts", "snapshot.ts", "home.ts"]),
    );
    const touching = files.filter((file) => {
      const source = readFileSync(join(dir, file), "utf8");
      return (
        file === "client.ts" ||
        /readSecret|from "\.\/client"|from "\.\.\/server\/client"/.test(source)
      );
    });
    expect(touching).toEqual(expect.arrayContaining(["client.ts", "refresh.ts"]));
    for (const file of files) {
      const first = readFileSync(join(dir, file), "utf8")
        .split("\n")
        .find((line) => line.trim() !== "");
      expect(first, `${file} must start with import "server-only"`).toBe('import "server-only";');
    }
  });

  it("[GHB-022] the failure codes live in a client-safe lib module that imports nothing server-side", () => {
    const source = readFileSync(
      join(process.cwd(), "src/features/github/lib/failure-codes.ts"),
      "utf8",
    );
    expect(source).not.toMatch(/server-only|@\/server|\/server\//);
    expect(source).not.toMatch(/^import /m);
  });

  it("[GHB-022] readSecret is called only by the refresh service", () => {
    const root = join(process.cwd(), "src/features/github");
    const sources = (readdirSync(root, { recursive: true }) as string[])
      .filter((file) => /\.(ts|tsx)$/.test(file) && !file.includes("__tests__"))
      .filter((file) => readFileSync(join(root, file), "utf8").includes("readSecret"));
    expect(sources).toEqual([join("server", "refresh.ts")]);
  });
});
