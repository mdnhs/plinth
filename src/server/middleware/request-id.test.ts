import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { requestId } from "./request-id";
import type { AppEnv } from "./types";

const make = () => new Hono<AppEnv>().use(requestId()).get("/x", (c) => c.text(c.get("requestId")));

describe("request id", () => {
  it("[PLT-001] reuses a valid incoming x-request-id", async () => {
    const res = await make().request("/x", { headers: { "x-request-id": "abc_DEF-12345" } });
    expect(res.headers.get("x-request-id")).toBe("abc_DEF-12345");
    expect(await res.text()).toBe("abc_DEF-12345");
  });

  it("[PLT-001] generates a new id when the incoming one is invalid or missing", async () => {
    for (const bad of ["short", "has space here!", "x".repeat(65)]) {
      const res = await make().request("/x", { headers: { "x-request-id": bad } });
      const id = res.headers.get("x-request-id");
      expect(id).not.toBe(bad);
      expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
    }
    const none = await make().request("/x");
    expect(none.headers.get("x-request-id")).toBeTruthy();
  });
});
