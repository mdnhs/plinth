import { Hono } from "hono";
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
});
