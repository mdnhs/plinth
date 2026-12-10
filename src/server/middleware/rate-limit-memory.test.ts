import { Hono } from "hono";
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorHandler } from "./error-handler";
import { clientKey, memoryRateLimit } from "./rate-limit-memory";
import { requestId } from "./request-id";
import type { AppEnv } from "./types";

const make = (limit = 120) =>
  new Hono<AppEnv>({ strict: false })
    .use(requestId())
    .use(memoryRateLimit({ limit, windowSeconds: 60, exempt: ["/health"] }))
    .get("/x", (c) => c.text("ok"))
    .get("/health", (c) => c.text("ok"))
    .onError(errorHandler);

afterEach(() => vi.useRealTimers());

describe("memory rate limit", () => {
  it("[PLT-004] the 121st request in a window is 429 rate_limited with retry-after", async () => {
    const app = make();
    for (let i = 0; i < 120; i++) expect((await app.request("/x")).status).toBe(200);
    const res = await app.request("/x");
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
    expect((await res.json()).error.code).toBe("rate_limited");
  });

  it("[PLT-004] exempt paths are never limited and a new window resets the count", async () => {
    vi.useFakeTimers();
    const app = make(2);
    for (let i = 0; i < 10; i++) expect((await app.request("/health")).status).toBe(200);
    await app.request("/x");
    await app.request("/x");
    expect((await app.request("/x")).status).toBe(429);
    vi.advanceTimersByTime(61_000);
    expect((await app.request("/x")).status).toBe(200);
  });

  it("[PLT-004] clients are counted separately", async () => {
    const app = make(1);
    const hit = (ip: string) => app.request("/x", { headers: { "x-forwarded-for": ip } });
    expect((await hit("1.1.1.1")).status).toBe(200);
    expect((await hit("1.1.1.1")).status).toBe(429);
    expect((await hit("2.2.2.2")).status).toBe(200);
  });

  it("[PLT-005] key is first x-forwarded-for address, then x-real-ip, then unknown", async () => {
    const keyOf = async (headers: Record<string, string>) => {
      let key = "";
      const app = new Hono().get("/", (c) => {
        key = clientKey(c);
        return c.text("");
      });
      await app.request("/", { headers });
      return key;
    };
    expect(await keyOf({ "x-forwarded-for": "9.9.9.9, 8.8.8.8", "x-real-ip": "7.7.7.7" })).toBe(
      "9.9.9.9",
    );
    expect(await keyOf({ "x-real-ip": "7.7.7.7" })).toBe("7.7.7.7");
    expect(await keyOf({})).toBe("unknown");
  });

  it("[PLT-004] caps tracked keys: sweeps expired first, then fails closed on a shared overflow bucket", async () => {
    let now = 1_000_000;
    const app = new Hono<AppEnv>()
      .use(requestId())
      .use(memoryRateLimit({ limit: 1, windowSeconds: 60, maxKeys: 3, now: () => now }))
      .get("/x", (c) => c.text("ok"))
      .onError(errorHandler);
    const hit = (ip: string) => app.request("/x", { headers: { "x-forwarded-for": ip } });
    for (const ip of ["a", "b", "c"]) expect((await hit(ip)).status).toBe(200);
    // Map full of live keys: new keys share one overflow bucket (1 allowed, rest limited).
    expect((await hit("d")).status).toBe(200);
    expect((await hit("e")).status).toBe(429);
    // After the window the expired entries are swept and real keys are tracked again.
    now += 61_000;
    expect((await hit("e")).status).toBe(200);
    expect((await hit("f")).status).toBe(200);
  });

  it("[PLT-004] an exempt path matches with a trailing slash", async () => {
    const app = make(1);
    for (let i = 0; i < 5; i++) expect((await app.request("/health/")).status).toBe(200);
  });
});
