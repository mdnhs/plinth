import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutosave, type SaveOutcome } from "../components/admin/use-autosave";

type Deferred = { resolve: (outcome: SaveOutcome) => void };

function setup(options: { online?: boolean } = {}) {
  const calls: Deferred[] = [];
  const save = vi.fn(
    () =>
      new Promise<SaveOutcome>((resolve) => {
        calls.push({ resolve });
      }),
  );
  const hook = renderHook(
    ({ online }: { online: boolean }) => useAutosave({ save, delay: 2000, online }),
    { initialProps: { online: options.online ?? true } },
  );
  return { save, calls, hook };
}

const flush = () => act(async () => {});

describe("useAutosave", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("[BLG-041] saves 2 s after the last change, once", async () => {
    const { save, calls, hook } = setup();
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(1500));
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(1999));
    expect(save).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(hook.result.current.status).toBe("saving");
    calls[0]!.resolve("ok");
    await flush();
    expect(hook.result.current.status).toBe("saved");
    expect(hook.result.current.pending).toBe(false);
  });

  it("[BLG-041] one save in flight at a time; a change during a save saves again after it", async () => {
    const { save, calls, hook } = setup();
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    // The second save waits for the first.
    expect(save).toHaveBeenCalledTimes(1);
    calls[0]!.resolve("ok");
    await flush();
    expect(save).toHaveBeenCalledTimes(2);
    expect(hook.result.current.pending).toBe(true);
    calls[1]!.resolve("ok");
    await flush();
    expect(hook.result.current.pending).toBe(false);
  });

  it("[BLG-041] a 409 stops autosave until reset", async () => {
    const { save, calls, hook } = setup();
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    calls[0]!.resolve("conflict");
    await flush();
    expect(hook.result.current.status).toBe("conflict");
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(5000));
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    expect(hook.result.current.pending).toBe(true);
    act(() => hook.result.current.reset());
    expect(hook.result.current.status).toBe("idle");
    expect(hook.result.current.pending).toBe(false);
  });

  it("[BLG-041] a post too large to save stops autosave: no retry loop", async () => {
    const { save, calls, hook } = setup();
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    calls[0]!.resolve("too_large");
    await flush();
    expect(hook.result.current.status).toBe("too_large");
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(60_000));
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    // "Try again" sends exactly one save; a second 413 stops again.
    act(() => void hook.result.current.retry());
    await flush();
    expect(save).toHaveBeenCalledTimes(2);
    calls[1]!.resolve("too_large");
    await flush();
    act(() => vi.advanceTimersByTime(60_000));
    await flush();
    expect(save).toHaveBeenCalledTimes(2);
    expect(hook.result.current.status).toBe("too_large");
  });

  it("[BLG-041] a save refused for a field waits for the next change, not a loop", async () => {
    const { save, calls, hook } = setup();
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    calls[0]!.resolve("invalid");
    await flush();
    act(() => vi.advanceTimersByTime(60_000));
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("[BLG-041] a failed save waits for Retry", async () => {
    const { save, calls, hook } = setup();
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    calls[0]!.resolve("error");
    await flush();
    expect(hook.result.current.status).toBe("error");
    act(() => vi.advanceTimersByTime(60_000));
    expect(save).toHaveBeenCalledTimes(1);
    act(() => void hook.result.current.retry());
    await flush();
    expect(save).toHaveBeenCalledTimes(2);
    calls[1]!.resolve("ok");
    await flush();
    expect(hook.result.current.status).toBe("saved");
  });

  it("[BLG-041] offline pauses autosave and coming back saves", async () => {
    const { save, calls, hook } = setup({ online: false });
    act(() => hook.result.current.change());
    act(() => vi.advanceTimersByTime(5000));
    await flush();
    expect(save).not.toHaveBeenCalled();
    expect(hook.result.current.status).toBe("offline");
    hook.rerender({ online: true });
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    calls[0]!.resolve("ok");
    await flush();
    expect(hook.result.current.status).toBe("saved");
  });

  it("[BLG-041] flush saves at once and answers whether everything is saved", async () => {
    const { save, calls, hook } = setup();
    act(() => hook.result.current.change());
    let done: Promise<boolean> | undefined;
    act(() => {
      done = hook.result.current.flush();
    });
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    calls[0]!.resolve("ok");
    await flush();
    await expect(done!).resolves.toBe(true);
    // A clean editor flushes without a save.
    let again: Promise<boolean> | undefined;
    act(() => {
      again = hook.result.current.flush();
    });
    await expect(again!).resolves.toBe(true);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("[BLG-042] an action settled for a revision: later changes stay pending and are saved after the debounce", async () => {
    const { save, calls, hook } = setup();
    act(() => hook.result.current.change());
    const seq = hook.result.current.revision();
    act(() => hook.result.current.change());
    act(() => hook.result.current.settled(seq));
    expect(hook.result.current.pending).toBe(true);
    act(() => vi.advanceTimersByTime(2000));
    await flush();
    expect(save).toHaveBeenCalledTimes(1);
    calls[0]!.resolve("ok");
    await flush();
    expect(hook.result.current.pending).toBe(false);
    // Settled with nothing newer: clean at once, no save.
    act(() => hook.result.current.change());
    act(() => hook.result.current.settled(hook.result.current.revision()));
    expect(hook.result.current.pending).toBe(false);
    act(() => vi.advanceTimersByTime(5000));
    expect(save).toHaveBeenCalledTimes(1);
  });
});
