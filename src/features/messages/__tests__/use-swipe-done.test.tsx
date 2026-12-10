import { act, renderHook } from "@testing-library/react";
import type { PointerEvent } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  SWIPE_DONE_RATIO,
  swipeAxis,
  swipeOffset,
  swipeReleases,
  useSwipeDone,
} from "../components/admin/use-swipe-done";

describe("swipe to mark done", () => {
  it("[MSG-065] the gesture is decided after 8px: mostly vertical scrolls, mostly horizontal swipes", () => {
    expect(swipeAxis(3, 4)).toBe("pending");
    expect(swipeAxis(-4, 20)).toBe("scroll");
    expect(swipeAxis(-30, 6)).toBe("swipe");
    expect(swipeAxis(25, 2)).toBe("swipe");
  });

  it("[MSG-065] the row follows the finger to the left only, at most its own width", () => {
    expect(swipeOffset(40, 358)).toBe(0);
    expect(swipeOffset(-120, 358)).toBe(-120);
    expect(swipeOffset(-500, 358)).toBe(-358);
  });

  it("[MSG-065] a release past 30% of the width marks done; a shorter swipe snaps back", () => {
    expect(SWIPE_DONE_RATIO).toBe(0.3);
    expect(swipeReleases(-108, 358)).toBe(true);
    expect(swipeReleases(-107, 358)).toBe(false);
    expect(swipeReleases(-20, 358)).toBe(false);
  });
});

describe("useSwipeDone", () => {
  const target = {
    getBoundingClientRect: () => ({ width: 300 }),
    setPointerCapture: () => {},
  };
  const ev = (x: number, y = 100) =>
    ({
      pointerId: 1,
      isPrimary: true,
      pointerType: "touch",
      button: 0,
      clientX: x,
      clientY: y,
      currentTarget: target,
    }) as unknown as PointerEvent<HTMLElement>;
  const swipe = async (hook: { current: ReturnType<typeof useSwipeDone> }, to: number) => {
    act(() => hook.current.handlers.onPointerDown(ev(280)));
    act(() => hook.current.handlers.onPointerMove(ev(260)));
    act(() => hook.current.handlers.onPointerMove(ev(to)));
    await act(async () => hook.current.handlers.onPointerUp(ev(to)));
  };

  it("[MSG-065] a release past 30% whose write fails snaps the row back", async () => {
    let finish: (ok: boolean) => void = () => {};
    const onDone = vi.fn(() => new Promise<boolean>((resolve) => (finish = resolve)));
    const { result } = renderHook(() =>
      useSwipeDone({ onDone, disabled: false, resetKey: "new:1" }),
    );
    await swipe(result, 100);
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(result.current.offset).toBe(-300);
    await act(async () => finish(false));
    expect(result.current.offset).toBe(0);
  });

  it("[MSG-065] a release whose write throws also snaps the row back", async () => {
    const onDone = vi.fn(() => Promise.reject(new Error("network")));
    const { result } = renderHook(() =>
      useSwipeDone({ onDone, disabled: false, resetKey: "new:1" }),
    );
    await swipe(result, 100);
    await act(async () => {});
    expect(result.current.offset).toBe(0);
  });

  it("[MSG-065] a row that stays listed after done (All tab) snaps back when its status or version changes", async () => {
    const onDone = vi.fn(async () => true);
    const { result, rerender } = renderHook(
      ({ resetKey }) => useSwipeDone({ onDone, disabled: false, resetKey }),
      { initialProps: { resetKey: "new:1" } },
    );
    await swipe(result, 100);
    expect(result.current.offset).toBe(-300);
    rerender({ resetKey: "done:2" });
    expect(result.current.offset).toBe(0);
  });
});
