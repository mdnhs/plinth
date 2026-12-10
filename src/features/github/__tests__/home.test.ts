import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import { forbiddenFetch } from "./support/github-fetch";

const cacheCalls: string[][] = [];
vi.mock("next/cache", () => ({
  cacheTag: (...tags: string[]) => cacheCalls.push(tags),
  cacheLife: () => {},
  revalidateTag: () => {},
}));

const DB_ERROR = 'relation "github_snapshot" does not exist (postgres://user:pw@host/db)';

/** A database whose every query fails with `error`. */
function failingDb(error: unknown = new Error(DB_ERROR)): Db {
  const fail = () => {
    throw error;
  };
  return { select: fail, execute: fail } as unknown as Db;
}

// The cached read takes its database from `getDb()`; here it is a database whose reads fail.
let processDb: Db = failingDb();
vi.mock("@/server/db/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/server/db/client")>()),
  getDb: () => processDb,
}));

const { getGithubHome, readGithubHome } = await import("../server/home");

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  processDb = failingDb();
  cacheCalls.length = 0;
});

describe("readGithubHome without a database", () => {
  it("[GHB-003] a failed uncached read never throws: it is absent, logged once without details, and calls no fetch", async () => {
    const fetch = forbiddenFetch();
    vi.stubGlobal("fetch", fetch);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(readGithubHome({ db: failingDb() })).resolves.toEqual({ state: "absent" });
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith("github home read failed");
    expect(fetch).not.toHaveBeenCalled();
  });

  it("[GHB-003] a Next prerender-abort rejection (with a digest) is rethrown, never turned into absent", async () => {
    const abort = Object.assign(new Error("hanging promise"), {
      digest: "HANGING_PROMISE_REJECTION",
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(readGithubHome({ db: failingDb(abort) })).rejects.toBe(abort);
  });
});

describe("getGithubHome on a failing database", () => {
  it("[GHB-003] the cached read rejects on a database error, so no absent value is cached", async () => {
    const fetch = forbiddenFetch();
    vi.stubGlobal("fetch", fetch);
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(getGithubHome()).rejects.toThrow();
    expect(cacheCalls).toEqual([["github", "site-settings"]]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("[GHB-003] the cached read rethrows a prerender-abort rejection unchanged", async () => {
    const abort = Object.assign(new Error("hanging promise"), {
      digest: "HANGING_PROMISE_REJECTION",
    });
    processDb = failingDb(abort);
    await expect(getGithubHome()).rejects.toBe(abort);
  });
});
