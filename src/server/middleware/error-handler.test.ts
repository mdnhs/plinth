import { Hono } from "hono";
import { HTTPException } from "hono/http-exception";
import { describe, expect, it, vi } from "vitest";
import { errorHandler, notFoundHandler } from "./error-handler";
import { requestId } from "./request-id";
import type { AppEnv } from "./types";

const make = () =>
  new Hono<AppEnv>()
    .use(requestId())
    .get("/boom", () => {
      throw new Error("secret detail with stack");
    })
    .notFound(notFoundHandler)
    .onError(errorHandler);

describe("error contract", () => {
  it("[PLT-002] unknown route is 404 not_found in the shared shape", async () => {
    const res = await make().request("/nope", { headers: { "x-request-id": "req-12345678" } });
    expect(res.status).toBe(404);
    expect(res.headers.get("x-request-id")).toBe("req-12345678");
    expect(await res.json()).toEqual({
      error: { code: "not_found", message: "Not found", requestId: "req-12345678" },
    });
  });

  it("[PLT-002] a thrown error is 500 internal with no stack or message, cause logged with the id", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await make().request("/boom", { headers: { "x-request-id": "req-12345678" } });
    const text = await res.text();
    expect(res.status).toBe(500);
    expect(JSON.parse(text).error).toEqual({
      code: "internal",
      message: "Internal error",
      requestId: "req-12345678",
    });
    expect(text).not.toContain("secret detail");
    expect(text).not.toContain("stack");
    expect(log).toHaveBeenCalledWith("api error", "req-12345678", expect.any(Error));
    log.mockRestore();
  });

  it("[PLT-002] 4xx HTTPException maps to a code by status", async () => {
    const expected: Record<number, string> = {
      400: "bad_request",
      401: "unauthorized",
      403: "forbidden",
      404: "not_found",
      413: "payload_too_large",
      418: "bad_request",
      429: "rate_limited",
    };
    for (const [status, code] of Object.entries(expected)) {
      const app = new Hono<AppEnv>()
        .use(requestId())
        .get("/x", () => {
          throw new HTTPException(Number(status) as 400, { message: "lib detail" });
        })
        .onError(errorHandler);
      const res = await app.request("/x");
      const text = await res.text();
      expect(res.status).toBe(Number(status));
      expect(JSON.parse(text).error.code).toBe(code);
      expect(text).not.toContain("lib detail");
    }
  });
});
