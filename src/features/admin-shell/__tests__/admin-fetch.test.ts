import { beforeEach, describe, expect, it, vi } from "vitest";
import { adminFetch } from "../lib/admin-fetch";
import { apiErrorToFieldErrors, validationSummary } from "../lib/api-errors";

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });

const apiError = (code: string, message: string, extra: Record<string, unknown> = {}) => ({
  error: { code, message, requestId: "r1", ...extra },
});

describe("apiErrorToFieldErrors", () => {
  it("[ADM-065] maps 400 validation_failed issues to { path: message }, first message per field", () => {
    const body = apiError("validation_failed", "Validation failed", {
      issues: [
        { path: ["title"], message: "Too long" },
        { path: ["seo", "description"], message: "Required" },
        { path: ["title"], message: "Second message" },
        { path: [], message: "Whole form" },
      ],
    });
    expect(apiErrorToFieldErrors(body)).toEqual({
      title: "Too long",
      "seo.description": "Required",
      "": "Whole form",
    });
  });

  it("[ADM-063] anything that is not validation_failed maps to no field errors", () => {
    expect(apiErrorToFieldErrors(apiError("version_conflict", "x"))).toEqual({});
    expect(apiErrorToFieldErrors(null)).toEqual({});
    expect(apiErrorToFieldErrors("oops")).toEqual({});
    expect(
      apiErrorToFieldErrors(apiError("validation_failed", "x", { issues: [{ path: 3 }] })),
    ).toEqual({});
  });
});

describe("validationSummary", () => {
  it("[ADM-063] states how many fields need attention, singular and plural; none gives null", () => {
    expect(validationSummary({})).toBeNull();
    expect(validationSummary({ title: "Required" })).toBe(
      "1 field needs attention before you can save.",
    );
    expect(validationSummary({ title: "a", "seo.description": "b" })).toBe(
      "2 fields need attention before you can save.",
    );
  });
});

describe("adminFetch", () => {
  const location = { pathname: "/admin/settings", search: "?tab=seo", hash: "", assign: vi.fn() };
  const fetchMock = vi.fn<typeof fetch>();
  const call = (init?: Parameters<typeof adminFetch>[1]) =>
    adminFetch<{ ok: boolean }>("/api/admin/settings", init, { fetch: fetchMock, location });

  beforeEach(() => {
    fetchMock.mockReset();
    location.assign.mockReset();
  });

  it("[ADM-008] sends same-origin credentials and JSON, and returns the parsed body on success", async () => {
    fetchMock.mockResolvedValue(json(200, { ok: true }));
    await expect(call({ method: "PATCH", json: { version: 1 } })).resolves.toEqual({
      ok: true,
      status: 200,
      data: { ok: true },
    });
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.credentials).toBe("same-origin");
    expect(init?.body).toBe('{"version":1}');
    expect(new Headers(init?.headers).get("content-type")).toBe("application/json");
  });

  it("[ADM-007] 401 sends the client to sign-in with the current path as next and reason=expired", async () => {
    fetchMock.mockResolvedValue(json(401, apiError("unauthorized", "Sign in required")));
    await expect(call()).resolves.toEqual({ ok: false, kind: "unauthorized" });
    expect(location.assign).toHaveBeenCalledWith(
      "/admin/sign-in?next=%2Fadmin%2Fsettings%3Ftab%3Dseo&reason=expired",
    );
  });

  it("[ADM-065] 409 version_conflict is a typed VersionConflict result (the caller keeps the input)", async () => {
    fetchMock.mockResolvedValue(json(409, apiError("version_conflict", "Changed elsewhere")));
    await expect(call()).resolves.toEqual({
      ok: false,
      kind: "version_conflict",
      message: "Changed elsewhere",
    });
    expect(location.assign).not.toHaveBeenCalled();
  });

  it("[ADM-065] 400 validation_failed returns field errors", async () => {
    fetchMock.mockResolvedValue(
      json(
        400,
        apiError("validation_failed", "Validation failed", {
          issues: [{ path: ["title"], message: "Required" }],
        }),
      ),
    );
    await expect(call()).resolves.toEqual({
      ok: false,
      kind: "validation",
      fieldErrors: { title: "Required" },
    });
  });

  it("[ADM-065] 429 rate_limited returns the wait from retry-after", async () => {
    fetchMock.mockResolvedValue(
      json(429, apiError("rate_limited", "Too many"), { "retry-after": "90" }),
    );
    await expect(call()).resolves.toEqual({
      ok: false,
      kind: "rate_limited",
      retryAfterSeconds: 90,
    });
  });

  it("[ADM-065] 500 and other errors carry status and code; a network failure is kind network", async () => {
    fetchMock.mockResolvedValueOnce(json(500, apiError("internal", "Internal error")));
    await expect(call()).resolves.toEqual({
      ok: false,
      kind: "error",
      status: 500,
      code: "internal",
      message: "Internal error",
    });
    fetchMock.mockResolvedValueOnce(new Response("<html>", { status: 502 }));
    await expect(call()).resolves.toMatchObject({ ok: false, kind: "error", status: 502 });
    fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(call()).resolves.toEqual({ ok: false, kind: "network" });
  });

  it("[ADM-008] a 204 success has no data", async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }));
    await expect(call({ method: "DELETE" })).resolves.toEqual({
      ok: true,
      status: 204,
      data: undefined,
    });
  });
});
