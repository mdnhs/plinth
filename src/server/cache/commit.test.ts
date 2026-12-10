import { Hono } from "hono";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { errorHandler } from "../middleware/error-handler";
import { requestId } from "../middleware/request-id";
import type { AppEnv } from "../middleware/types";
import { cacheTags, tagFor } from "./tags";

const revalidateTag = vi.fn();
vi.mock("next/cache", () => ({ revalidateTag: (...a: unknown[]) => revalidateTag(...a) }));

const { commitAndRevalidate, RevalidateFailedError } = await import("./commit");

beforeEach(() => {
  revalidateTag.mockReset();
});

describe("cache tag registry and commitAndRevalidate", () => {
  it("[PLT-015] tags come from one registry", () => {
    expect(cacheTags.siteSettings).toBe("site-settings");
    expect(tagFor("project", "abc")).toBe("project:abc");
  });

  it("[PLT-015] work runs once, then each tag is revalidated with immediate expiry, deduplicated", async () => {
    const order: string[] = [];
    const work = vi.fn(async () => {
      order.push("work");
      return 42;
    });
    revalidateTag.mockImplementation((tag: string) => order.push(`tag:${tag}`));
    const result = await commitAndRevalidate(["a", "b", "a"], work);
    expect(result).toBe(42);
    expect(work).toHaveBeenCalledTimes(1);
    expect(order).toEqual(["work", "tag:a", "tag:b"]);
    expect(revalidateTag).toHaveBeenCalledWith("a", { expire: 0 });
  });

  it("[PLT-015] if work throws nothing is revalidated and the error propagates unchanged", async () => {
    const boom = new Error("db down");
    await expect(
      commitAndRevalidate(["a"], async () => {
        throw boom;
      }),
    ).rejects.toBe(boom);
    expect(revalidateTag).not.toHaveBeenCalled();
  });

  it("[PLT-016] a failing tag still lets the others be attempted, then RevalidateFailedError lists the failed tags", async () => {
    revalidateTag.mockImplementation((tag: string) => {
      if (tag === "a" || tag === "c") throw new Error("nope");
    });
    const err = await commitAndRevalidate(["a", "b", "c"], async () => 1).catch((e) => e);
    expect(err).toBeInstanceOf(RevalidateFailedError);
    expect(err.tags).toEqual(["a", "c"]);
    expect(revalidateTag).toHaveBeenCalledTimes(3);
  });

  it("[PLT-016] the API answers 500 revalidate_failed saying saved but refresh failed", async () => {
    revalidateTag.mockImplementation(() => {
      throw new Error("nope");
    });
    vi.spyOn(console, "error").mockImplementation(() => {});
    const app = new Hono<AppEnv>()
      .use(requestId())
      .post("/w", async (c) => c.json(await commitAndRevalidate(["a"], async () => ({ ok: true }))))
      .onError(errorHandler);
    const res = await app.request("/w", {
      method: "POST",
      headers: { "x-request-id": "req-12345678" },
    });
    expect(res.status).toBe(500);
    const { error } = await res.json();
    expect(error.code).toBe("revalidate_failed");
    expect(error.message).toMatch(/saved/i);
    expect(error.message).toMatch(/refresh failed/i);
    expect(error.requestId).toBe("req-12345678");
  });
});
