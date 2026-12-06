import { renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { useSerialSaves } from "./use-serial-saves";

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
