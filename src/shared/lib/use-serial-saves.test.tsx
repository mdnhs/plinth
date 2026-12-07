import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { createSerialSaves, useSerialSaves } from "./use-serial-saves";

/** A save whose answer the test decides; records when it starts. */
function deferred(log: string[], name: string) {
  let answer!: (ok: boolean) => void;
  let fail!: (error: Error) => void;
  const save = () => {
    log.push(`start ${name}`);
    return new Promise<boolean>((resolve, reject) => {
      answer = resolve;
      fail = reject;
    });
  };
  return { save, answer: (ok: boolean) => answer(ok), fail: (e: Error) => fail(e) };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

describe("useSerialSaves", () => {
  it("[PRJ-034] runs order saves one after the other", async () => {
    const log: string[] = [];
    const { result } = renderHook(() => useSerialSaves());
    const a = deferred(log, "a");
    const b = deferred(log, "b");
    void result.current(a.save);
    const done = result.current(b.save);
    await tick();
    expect(log).toEqual(["start a"]);
    a.answer(true);
    await tick();
    expect(log).toEqual(["start a", "start b"]);
    b.answer(true);
    await done;
  });

  it("[PRJ-034] a save that throws drops the saves queued behind it; the queue never rejects and later saves run", async () => {
    const log: string[] = [];
    const { result } = renderHook(() => useSerialSaves());
    const a = deferred(log, "a");
    const b = deferred(log, "b");
    const first = result.current(a.save);
    const second = result.current(b.save);
    await tick();
    a.fail(new Error("network"));
    // Neither promise rejects, and b (queued while a ran) never starts.
    await expect(first).resolves.toBeUndefined();
    await expect(second).resolves.toBeUndefined();
    expect(log).toEqual(["start a"]);
    // A save queued after the failure ran goes ahead.
    const c = deferred(log, "c");
    const third = result.current(c.save);
    await tick();
    expect(log).toEqual(["start a", "start c"]);
    c.answer(true);
    await third;
  });
});

describe("createSerialSaves", () => {
  it("[TEC-034] two lists' queues are independent: a failure in one drops nothing queued in the other", async () => {
    const log: string[] = [];
    const groups = createSerialSaves();
    const tiles = createSerialSaves();
    const a = deferred(log, "groups 1");
    const b = deferred(log, "groups 2");
    const c = deferred(log, "tiles 1");
    void groups(a.save);
    const dropped = groups(b.save);
    const other = tiles(c.save);
    await tick();
    expect(log).toEqual(["start groups 1", "start tiles 1"]);
    a.answer(false);
    c.answer(true);
    await Promise.all([dropped, other]);
    // The failed list drops its queued save; the other list's save ran on its own.
    expect(log).toEqual(["start groups 1", "start tiles 1"]);
  });
});
