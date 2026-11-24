import { beforeEach, describe, expect, it, vi } from "vitest";

const checkDb = vi.fn<() => Promise<boolean>>();
vi.mock("./db/health", () => ({ checkDb: () => checkDb() }));

import { createApp } from "./app";

beforeEach(() => checkDb.mockReset());

describe("api app", () => {
  it("[API-001] GET /api/health is 200 when the database is up", async () => {
    checkDb.mockResolvedValue(true);
    const res = await createApp().request("/api/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok", db: "up" });
  });

  it("[API-002] GET /api/health is 503 with db down when the database check fails", async () => {
    checkDb.mockResolvedValue(false);
    const res = await createApp().request("/api/health");
    expect(res.status).toBe(503);
    expect(await res.json()).toEqual({ status: "degraded", db: "down" });
  });

  it("[API-003] an unknown API path returns JSON 404, not HTML", async () => {
    const res = await createApp().request("/api/nope");
    expect(res.status).toBe(404);
    expect(res.headers.get("content-type")).toContain("application/json");
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("[API-004] a wrong method on a known path returns JSON 404", async () => {
    const res = await createApp().request("/api/health", { method: "POST" });
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: "not_found" });
  });

  it("[API-005] a trailing slash behaves like the same path", async () => {
    checkDb.mockResolvedValue(true);
    const res = await createApp().request("/api/health/");
    expect(res.status).toBe(200);
  });

  it("[API-006] an exception becomes a 500 JSON without leaking details", async () => {
    const app = createApp();
    app.get("/boom", () => {
      throw new Error("secret detail with stack");
    });
    const res = await app.request("/api/boom");
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "internal" });
    expect(text).not.toContain("secret detail");
  });

  it("[API-007] responses carry a JSON content type", async () => {
    checkDb.mockResolvedValue(true);
    const res = await createApp().request("/api/health");
    expect(res.headers.get("content-type")).toContain("application/json");
  });
});
