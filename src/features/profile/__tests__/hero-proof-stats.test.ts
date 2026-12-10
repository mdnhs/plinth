import { afterEach, describe, expect, it } from "vitest";
import { registerHeroProofStat, resolveHeroProofStats } from "../server/queries";

describe("hero proof stats registry", () => {
  afterEach(() => {
    for (const id of ["a", "b", "c", "d", "e", "bad"]) registerHeroProofStat(id, 0, null);
  });

  it("[PRO-046] is empty until a slice registers a source with data", async () => {
    expect(await resolveHeroProofStats()).toEqual([]);
    registerHeroProofStat("a", 1, async () => null);
    registerHeroProofStat("b", 2, async () => ({ value: " ", label: "empty value" }));
    expect(await resolveHeroProofStats()).toEqual([]);
  });

  it("[PRO-046] orders sources, skips failing ones and keeps at most four", async () => {
    registerHeroProofStat("c", 3, async () => ({ value: "3", label: "third" }));
    registerHeroProofStat("a", 1, async () => ({ value: "1", label: "first" }));
    registerHeroProofStat("bad", 2, async () => {
      throw new Error("slice down");
    });
    registerHeroProofStat("b", 2, async () => ({ value: "2", label: "second" }));
    registerHeroProofStat("d", 4, async () => ({ value: "4", label: "fourth" }));
    registerHeroProofStat("e", 5, async () => ({ value: "5", label: "fifth" }));
    expect((await resolveHeroProofStats()).map((s) => s.value)).toEqual(["1", "2", "3", "4"]);
  });

  it("[PRO-046] rethrows a Next prerender abort (an error carrying a digest) instead of hiding the stat", async () => {
    registerHeroProofStat("a", 1, async () => ({ value: "1", label: "first" }));
    for (const digest of ["DYNAMIC_SERVER_USAGE", "HANGING_PROMISE_REJECTION"]) {
      const abort = Object.assign(new Error("prerender abort"), { digest });
      registerHeroProofStat("bad", 2, async () => {
        throw abort;
      });
      await expect(resolveHeroProofStats()).rejects.toBe(abort);
    }
    // A plain read failure still only drops that one stat.
    registerHeroProofStat("bad", 2, async () => {
      throw new Error("slice down");
    });
    expect((await resolveHeroProofStats()).map((s) => s.value)).toEqual(["1"]);
  });
});
