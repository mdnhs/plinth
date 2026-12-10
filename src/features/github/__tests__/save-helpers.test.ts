import { describe, expect, it } from "vitest";
import { githubSaveNeedsRefresh, githubSnapshotReplaced } from "../server/snapshot";

describe("GitHub save helpers", () => {
  it("[GHB-006] a new or changed username, or a saved token, needs a refresh; nothing else does", () => {
    const needs = (
      previousUsername: string | null,
      nextUsername: string | null,
      tokenSaved: boolean,
    ) => githubSaveNeedsRefresh({ previousUsername, nextUsername, tokenSaved });
    expect(needs(null, "alexrivera", false)).toBe(true);
    expect(needs("octo-cat", "alexrivera", false)).toBe(true);
    // A case-only change refreshes, so the display follows.
    expect(needs("alexrivera", "AlexRivera", false)).toBe(true);
    expect(needs("alexrivera", "alexrivera", true)).toBe(true);
    expect(needs("alexrivera", "alexrivera", false)).toBe(false);
    // Nothing to fetch without a username, token or not.
    expect(needs("alexrivera", null, false)).toBe(false);
    expect(needs("alexrivera", null, true)).toBe(false);
    expect(needs(null, null, true)).toBe(false);
  });

  it("[GHB-007] a replaced or removed username drops the snapshot; a case-only change or a first username keeps it", () => {
    expect(githubSnapshotReplaced("octo-cat", "alexrivera")).toBe(true);
    expect(githubSnapshotReplaced("alexrivera", null)).toBe(true);
    expect(githubSnapshotReplaced("alexrivera", "AlexRivera")).toBe(false);
    expect(githubSnapshotReplaced("alexrivera", "alexrivera")).toBe(false);
    expect(githubSnapshotReplaced(null, "alexrivera")).toBe(false);
    expect(githubSnapshotReplaced(null, null)).toBe(false);
  });
});
