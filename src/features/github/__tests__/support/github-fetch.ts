import { expect, onTestFinished, vi } from "vitest";
import { GITHUB_GRAPHQL_URL } from "../../server/client";

/** A token-shaped value that must never appear outside the `Authorization` header (GHB-021). */
export const SENTINEL_TOKEN = "github_pat_11SENTINEL0000TOKEN0000secret9999";

export type FetchReply = Response | Error | (() => Response | Promise<Response>);

export type GithubFetchStub = ReturnType<typeof vi.fn<typeof fetch>> & {
  /** Every URL the stub was called with that is not `GITHUB_GRAPHQL_URL`. */
  foreignUrls: string[];
};

/**
 * An injected `fetch` that never touches the network. Each call takes the next reply (the last one repeats); a
 * reply that is an `Error` is thrown, as a failed `fetch` would. Every call's URL is checked against the one
 * GitHub host: the client maps a thrown error to `network`, so a foreign URL is recorded and the test fails when
 * it finishes instead of the check being swallowed.
 */
export function githubFetch(...replies: FetchReply[]): GithubFetchStub {
  const foreignUrls: string[] = [];
  let index = 0;
  const stub = vi.fn<typeof fetch>(async (input) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== GITHUB_GRAPHQL_URL) foreignUrls.push(url);
    const reply = replies[Math.min(index, replies.length - 1)];
    index += 1;
    if (reply === undefined) throw new Error("githubFetch: no reply configured");
    if (reply instanceof Error) throw reply;
    if (typeof reply === "function") return reply();
    return reply.clone();
  }) as GithubFetchStub;
  stub.foreignUrls = foreignUrls;
  onTestFinished(() => {
    expect(foreignUrls, "the injected fetch saw a host other than api.github.com").toEqual([]);
  });
  return stub;
}

/** A fetch that fails the test if anything calls it (render and read paths, GHB-003, GHB-069). */
export function forbiddenFetch(): ReturnType<typeof vi.fn<typeof fetch>> {
  return vi.fn<typeof fetch>(async () => {
    throw new Error("no fetch is allowed here");
  });
}

export function jsonResponse(
  body: unknown,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(JSON.stringify(body), {
    status: init.status ?? 200,
    headers: { "content-type": "application/json", ...init.headers },
  });
}

export function textResponse(
  body: string,
  init: { status?: number; headers?: Record<string, string> } = {},
): Response {
  return new Response(body, { status: init.status ?? 200, headers: init.headers });
}
