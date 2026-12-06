import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DeadlineExceededError,
  ROUTE_STATUS_DEADLINE_MS,
  ROUTE_STATUS_STATEMENT_TIMEOUT_MS,
  withDeadline,
} from "./route-status";

afterEach(() => {
  vi.useRealTimers();
});

describe("route status helpers", () => {
  it("the statement timeout sits under the overall deadline, which stays at most 2 s", () => {
    expect(ROUTE_STATUS_STATEMENT_TIMEOUT_MS).toBeLessThan(ROUTE_STATUS_DEADLINE_MS);
    expect(ROUTE_STATUS_DEADLINE_MS).toBeLessThanOrEqual(2000);
  });

  it("withDeadline resolves with the promise's value when it settles in time", async () => {
    await expect(withDeadline(Promise.resolve("ok"), 50)).resolves.toBe("ok");
  });

  it("withDeadline passes the promise's own rejection through", async () => {
    const boom = new Error("db down");
    await expect(withDeadline(Promise.reject(boom), 50)).rejects.toBe(boom);
  });

  it("withDeadline rejects a read that never settles once the deadline passes, so callers fail open", async () => {
    vi.useFakeTimers();
    const never = new Promise<string>(() => {});
    const read = withDeadline(never, 1500, "projects route status read");
    const settled = read.then(
      () => "resolved",
      (error: unknown) => error,
    );
    await vi.advanceTimersByTimeAsync(1499);
    let early: unknown = "pending";
    void settled.then((v) => {
      early = v;
    });
    await Promise.resolve();
    expect(early).toBe("pending");
    await vi.advanceTimersByTimeAsync(1);
    const error = await settled;
    expect(error).toBeInstanceOf(DeadlineExceededError);
    expect((error as Error).message).toBe("projects route status read exceeded 1500 ms");

    // The pattern every proxy decision uses: a missed deadline turns into "serve the page".
    const decide = async () => {
      try {
        return await withDeadline(new Promise<string>(() => {}), 10);
      } catch {
        return "pass";
      }
    };
    const decision = decide();
    await vi.advanceTimersByTimeAsync(10);
    await expect(decision).resolves.toBe("pass");
  });

  it("withDeadline clears its timer once the promise settles", async () => {
    vi.useFakeTimers();
    await withDeadline(Promise.resolve(1), 1000);
    expect(vi.getTimerCount()).toBe(0);
  });
});
