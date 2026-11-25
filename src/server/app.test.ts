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
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("[API-004] a wrong method on a known path returns JSON 404", async () => {
    const res = await createApp().request("/api/health", { method: "POST" });
    expect(res.status).toBe(404);
    expect((await res.json()).error.code).toBe("not_found");
  });

  it("[API-005] a trailing slash behaves like the same path", async () => {
    checkDb.mockResolvedValue(true);
    const res = await createApp().request("/api/health/");
    expect(res.status).toBe(200);
  });

  it("[API-006] an exception becomes a 500 JSON without leaking details", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const app = createApp();
    app.get("/boom", () => {
      throw new Error("secret detail with stack");
    });
    const res = await app.request("/api/boom");
    expect(res.status).toBe(500);
    const text = await res.text();
    expect(JSON.parse(text).error.code).toBe("internal");
    expect(text).not.toContain("secret detail");
    log.mockRestore();
  });

  it("[API-007] responses carry a JSON content type", async () => {
    checkDb.mockResolvedValue(true);
    const res = await createApp().request("/api/health");
    expect(res.headers.get("content-type")).toContain("application/json");
  });

  it("[PLT-001] the composed app sets x-request-id on success and error responses", async () => {
    checkDb.mockResolvedValue(true);
    const ok = await createApp().request("/api/health");
    const missing = await createApp().request("/api/nope");
    expect(ok.headers.get("x-request-id")).toBeTruthy();
    expect(missing.headers.get("x-request-id")).toBeTruthy();
  });

  it("[PLT-004] the composed app limits /api/* but never /api/health", async () => {
    checkDb.mockResolvedValue(true);
    const app = createApp();
    for (let i = 0; i < 125; i++) expect((await app.request("/api/health")).status).toBe(200);
    for (let i = 0; i < 120; i++) await app.request("/api/nope");
    const res = await app.request("/api/nope");
    expect(res.status).toBe(429);
    expect(res.headers.get("retry-after")).toBeTruthy();
  });
});
