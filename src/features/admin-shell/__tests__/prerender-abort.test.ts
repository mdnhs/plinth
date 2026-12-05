import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearOverviewSources,
  collectOverviewData,
  registerOverviewSource,
} from "../server/overview-registry";
import { readAdminNavCounts, registerAdminNavCount } from "../server/nav-count-registry";

/**
 * The rejection Next gives a `"use cache"` call that starts after a prerender ended (a runtime prefetch of an admin
 * route aborts once its own uncached reads are pending). React expects it to propagate; a registry that catches
 * and logs it filled the production logs with `"use cache" called after prerender ended` (ADM-016).
 */
function prerenderAbort() {
  return Object.assign(
    new Error('During prerendering, "use cache" called after prerender ended rejects …'),
    { digest: "HANGING_PROMISE_REJECTION" },
  );
}

afterEach(() => {
  registerAdminNavCount("/admin/test", null);
  clearOverviewSources();
  vi.restoreAllMocks();
});

describe("registries and Next prerender aborts (ADM-016)", () => {
  it("[ADM-016] a nav count provider's prerender abort propagates and is not logged", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerAdminNavCount("/admin/test", () => Promise.reject(prerenderAbort()));
    await expect(readAdminNavCounts()).rejects.toMatchObject({
      digest: "HANGING_PROMISE_REJECTION",
    });
    expect(log).not.toHaveBeenCalled();
  });

  it("[ADM-016] a real nav count failure is still logged and leaves the count out", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    registerAdminNavCount("/admin/test", () => Promise.reject(new Error("db down")));
    expect((await readAdminNavCounts())["/admin/test"]).toBeUndefined();
    expect(log).toHaveBeenCalled();
  });

  it("[ADM-016] an Overview source's prerender abort propagates instead of marking the card failed", async () => {
    registerOverviewSource({ id: "test", stats: () => Promise.reject(prerenderAbort()) });
    await expect(collectOverviewData()).rejects.toMatchObject({
      digest: "HANGING_PROMISE_REJECTION",
    });
  });
});
