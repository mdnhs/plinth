import { beforeEach, describe, expect, it } from "vitest";
import { selectDirtyTotal, useUnsavedChanges } from "../store/unsaved-changes";

const store = () => useUnsavedChanges.getState();
const dirtyTotal = () => selectDirtyTotal(useUnsavedChanges.getState());

beforeEach(() => store().reset());

describe("useUnsavedChanges", () => {
  it("[ADM-036] forms register their dirty count and the store sums them", () => {
    expect(dirtyTotal()).toBe(0);
    store().register("general", { dirtyCount: 2 });
    store().register("seo", { dirtyCount: 1 });
    expect(dirtyTotal()).toBe(3);
    store().register("general", { dirtyCount: 0 });
    expect(dirtyTotal()).toBe(1);
    store().unregister("seo");
    expect(dirtyTotal()).toBe(0);
  });

  it("[ADM-036] negative or fractional counts are clamped to whole fields", () => {
    store().register("a", { dirtyCount: -3 });
    store().register("b", { dirtyCount: 2.7 });
    expect(dirtyTotal()).toBe(2);
  });

  it("[ADM-037] confirmLeave resolves true at once when nothing is dirty", async () => {
    await expect(store().confirmLeave()).resolves.toBe(true);
    expect(store().leaveRequest).toBeNull();
  });

  it("[ADM-037] confirmLeave while dirty opens a leave request with the field count; Keep editing resolves false", async () => {
    store().register("general", { dirtyCount: 3 });
    const answer = store().confirmLeave();
    expect(store().leaveRequest).toEqual({ dirtyCount: 3, noun: "page" });
    store().resolveLeave(false);
    await expect(answer).resolves.toBe(false);
    expect(store().leaveRequest).toBeNull();
    expect(dirtyTotal()).toBe(3);
  });

  it("[ADM-037] Discard changes resolves true, clears the dirty forms and bumps discardVersion", async () => {
    store().register("general", { dirtyCount: 3 });
    const before = store().discardVersion;
    const answer = store().confirmLeave();
    store().resolveLeave(true);
    await expect(answer).resolves.toBe(true);
    expect(dirtyTotal()).toBe(0);
    expect(store().discardVersion).toBe(before + 1);
  });

  it("[ADM-037] a second confirmLeave while one is open cancels the first (false)", async () => {
    store().register("general", { dirtyCount: 1 });
    const first = store().confirmLeave();
    const second = store().confirmLeave();
    await expect(first).resolves.toBe(false);
    store().resolveLeave(true);
    await expect(second).resolves.toBe(true);
  });
});
