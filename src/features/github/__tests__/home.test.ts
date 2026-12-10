import { afterEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import { readGithubHome } from "../server/home";
import { forbiddenFetch } from "./support/github-fetch";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** A database whose every query fails with a message naming a table and a connection detail. */
function failingDb(): Db {
  const fail = () => {
    throw new Error('relation "github_snapshot" does not exist (postgres://user:pw@host/db)');
  };
  return { select: fail, execute: fail } as unknown as Db;
}

describe("readGithubHome without a database", () => {
  it("[GHB-003] a failed read never throws: it is absent, logged once without details, and calls no fetch", async () => {
    const fetch = forbiddenFetch();
    vi.stubGlobal("fetch", fetch);
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(readGithubHome({ db: failingDb() })).resolves.toEqual({ state: "absent" });
    expect(error).toHaveBeenCalledTimes(1);
    expect(error).toHaveBeenCalledWith("github home read failed");
    expect(fetch).not.toHaveBeenCalled();
  });
});
