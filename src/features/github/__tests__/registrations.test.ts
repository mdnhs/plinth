import { afterEach, describe, expect, it, vi } from "vitest";
import type { GithubAdminView } from "../server/admin-view";
import type { GithubHomeView } from "../server/home";
import { FIGMA_LOGIN, FIGMA_TOTAL } from "./support/figma-calendar";

vi.mock("next/cache", () => ({
  cacheTag: () => {},
  cacheLife: () => {},
  revalidateTag: () => {},
  revalidatePath: () => {},
}));

const { defaultHomepageLayout, getRenderedSections, readSectionSummaries } =
  await import("@/features/sections");
const { resolveHeroProofStats } = await import("@/features/profile");
const { githubHeroStat, githubSectionPresent, githubSummary, orAbsent, registerGithubHooks } =
  await import("../server/registrations");
const { githubSyncOf } = await import("../server/admin-view");

const NOW = new Date("2026-12-10T12:00:00Z");
const PROFILE = `https://github.com/${FIGMA_LOGIN}`;
type Sync = GithubAdminView["sync"];

const sync = (overrides: Partial<Sync> = {}): Sync => ({
  state: "pending",
  fetchedAt: null,
  total: null,
  lastError: null,
  rateLimitResetAt: null,
  ...overrides,
});

function ready(total: number): GithubHomeView {
  return {
    state: "ready",
    username: FIGMA_LOGIN,
    profileUrl: PROFILE,
    total,
    fetchedAt: NOW.toISOString(),
    calendar: { total, weeks: [] } as unknown as Extract<
      GithubHomeView,
      { state: "ready" }
    >["calendar"],
  };
}
const pending: GithubHomeView = { state: "pending", username: FIGMA_LOGIN, profileUrl: PROFILE };
const failed: GithubHomeView = { state: "error", username: FIGMA_LOGIN, profileUrl: PROFILE };
const absent: GithubHomeView = { state: "absent" };

function layout(githubVisible: boolean) {
  const base = defaultHomepageLayout();
  return {
    ...base,
    sections: base.sections.map((s) =>
      s.type === "github" ? { ...s, visible: githubVisible } : s,
    ),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Sections row summary", () => {
  it("[GHB-046] after a success: Synced from @username with the relative time", () => {
    const fetchedAt = new Date(NOW.getTime() - 2 * 3600_000).toISOString();
    expect(
      githubSummary(
        { username: FIGMA_LOGIN, sync: sync({ state: "ready", fetchedAt, total: FIGMA_TOTAL }) },
        NOW,
      ),
    ).toEqual({ text: `Synced from @${FIGMA_LOGIN} · 2 hours ago` });
  });

  it("[GHB-046] a stored calendar stays Synced even when the last attempt failed", () => {
    const fetchedAt = new Date(NOW.getTime() - 26 * 3600_000).toISOString();
    expect(
      githubSummary(
        {
          username: FIGMA_LOGIN,
          sync: sync({
            state: "ready",
            fetchedAt,
            total: 3,
            lastError: { code: "network", at: NOW.toISOString() },
          }),
        },
        NOW,
      ),
    ).toEqual({ text: `Synced from @${FIGMA_LOGIN} · 1 day ago` });
  });

  it("[GHB-046] no calendar and a failed last attempt: Sync failed in the error colour", () => {
    const at = new Date(NOW.getTime() - 3 * 3600_000).toISOString();
    expect(
      githubSummary(
        {
          username: FIGMA_LOGIN,
          sync: sync({ state: "error", lastError: { code: "bad_credentials", at } }),
        },
        NOW,
      ),
    ).toEqual({ text: "Sync failed · 3 hours ago", tone: "error" });
  });

  it("[GHB-046] no line without a username, and none before the first attempt", () => {
    expect(githubSummary({ username: null, sync: sync({ state: "absent" }) }, NOW)).toBeNull();
    expect(githubSummary({ username: FIGMA_LOGIN, sync: sync() }, NOW)).toBeNull();
  });

  it("[GHB-046] the registered summary reads the sync status; without a username the row has no line", async () => {
    let status = {
      username: FIGMA_LOGIN as string | null,
      sync: githubSyncOf(FIGMA_LOGIN, {
        id: 1,
        username: FIGMA_LOGIN,
        calendar: null,
        total: null,
        fetchedAt: null,
        lastAttemptAt: new Date(NOW.getTime() - 60_000),
        lastErrorCode: "network",
        lastErrorAt: new Date(NOW.getTime() - 60_000),
        rateLimitResetAt: null,
      } as Parameters<typeof githubSyncOf>[1]),
    };
    registerGithubHooks({ readSync: async () => status, now: () => NOW });
    expect((await readSectionSummaries()).github).toEqual({
      text: "Sync failed · 1 minute ago",
      tone: "error",
    });
    status = { username: null, sync: sync({ state: "absent" }) };
    expect((await readSectionSummaries()).github).toBeUndefined();
  });
});

describe("hero proof stat", () => {
  it("[GHB-080] a ready calendar with a total gives the grouped value and the drawn label", () => {
    expect(githubHeroStat(ready(FIGMA_TOTAL), layout(true))).toEqual({
      value: "1,045",
      label: "GitHub contributions this year",
    });
    expect(githubHeroStat(ready(1_234_567), layout(true))?.value).toBe("1,234,567");
  });

  it("[GHB-080] a zero total, a pending, an error or an absent view gives no stat", () => {
    expect(githubHeroStat(ready(0), layout(true))).toBeNull();
    expect(githubHeroStat(pending, layout(true))).toBeNull();
    expect(githubHeroStat(failed, layout(true))).toBeNull();
    expect(githubHeroStat(absent, layout(true))).toBeNull();
  });

  it("[GHB-080] the stat hides with the section when the layout hides github (OD-273)", () => {
    expect(githubHeroStat(ready(FIGMA_TOTAL), layout(false))).toBeNull();
  });

  it("[GHB-080] the registered provider is order 3 and a rejected read hides it for the request", async () => {
    let home: () => Promise<GithubHomeView> = async () => ready(FIGMA_TOTAL);
    let visible = true;
    registerGithubHooks({ readHome: () => home(), readLayout: async () => layout(visible) });
    const mine = async () =>
      (await resolveHeroProofStats()).filter((s) => s.label === "GitHub contributions this year");
    expect(await mine()).toEqual([{ value: "1,045", label: "GitHub contributions this year" }]);
    visible = false;
    expect(await mine()).toEqual([]);
    visible = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
    home = async () => {
      throw new Error("db down");
    };
    expect(await mine()).toEqual([]);
  });
});

describe("section presence", () => {
  it("[GHB-060] the section is present for pending, error and ready, and not for absent", () => {
    expect(githubSectionPresent(pending)).toBe(true);
    expect(githubSectionPresent(failed)).toBe(true);
    expect(githubSectionPresent(ready(FIGMA_TOTAL))).toBe(true);
    expect(githubSectionPresent(absent)).toBe(false);
  });

  it("[GHB-003] a rejected home read leaves the section out for the request; a Next digest error is rethrown", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    let home: () => Promise<GithubHomeView> = async () => pending;
    registerGithubHooks({ readHome: () => home() });
    const rendered = async () =>
      (await getRenderedSections({ readLayout: async () => layout(true) })).map((s) => s.id);
    expect(await rendered()).toContain("github");

    home = async () => {
      throw new Error("db down");
    };
    expect(await rendered()).not.toContain("github");
    // Only a fixed line is logged, never the error (it could carry a query or a value).
    expect(error.mock.calls.flat().join(" ")).not.toContain("db down");

    // A prerender abort (dynamic usage) must reach Next, not be read as "absent".
    const abort = Object.assign(new Error("dynamic"), { digest: "DYNAMIC_SERVER_USAGE" });
    home = async () => {
      throw abort;
    };
    await expect(rendered()).rejects.toBe(abort);
    await expect(orAbsent(() => Promise.reject(abort), absent)).rejects.toBe(abort);
    const other = Object.assign(new Error("x"), { digest: "SOME_NEXT_DIGEST" });
    await expect(orAbsent(() => Promise.reject(other), absent)).rejects.toBe(other);
    await expect(orAbsent(() => Promise.reject(new Error("db")), absent)).resolves.toBe(absent);
  });
});
