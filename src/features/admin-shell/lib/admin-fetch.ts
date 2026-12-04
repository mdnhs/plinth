import { apiErrorToFieldErrors } from "./api-errors";

export type AdminFetchResult<T> =
  | { ok: true; status: number; data: T }
  | { ok: false; kind: "unauthorized" }
  | { ok: false; kind: "version_conflict"; message: string }
  | { ok: false; kind: "validation"; fieldErrors: Record<string, string> }
  | { ok: false; kind: "rate_limited"; retryAfterSeconds: number }
  | { ok: false; kind: "error"; status: number; code: string; message: string }
  | { ok: false; kind: "network" };

export type AdminFetchInit = Omit<RequestInit, "body"> & {
  body?: BodyInit | null;
  json?: unknown;
};

type LocationLike = Pick<Location, "pathname" | "search" | "hash" | "assign">;

export type AdminFetchDeps = {
  fetch?: typeof fetch;
  location?: LocationLike;
};

function parseRetryAfter(header: string | null): number {
  if (!header) return 60;
  const seconds = Number(header);
  return Number.isFinite(seconds) && seconds > 0 ? Math.ceil(seconds) : 60;
}

/**
 * Shared client fetcher for `/api/admin/*` (ADM-007, ADM-008, ADM-065): sends same-origin credentials,
 * redirects 401 to `/admin/sign-in?next=...&reason=expired`, and classifies 409, 400 validation, 429 and
 * network/500 errors into a typed union without throwing.
 */
export async function adminFetch<T = unknown>(
  url: string,
  init: AdminFetchInit = {},
  deps: AdminFetchDeps = {},
): Promise<AdminFetchResult<T>> {
  const fetchImpl = deps.fetch ?? globalThis.fetch;
  const loc = deps.location ?? globalThis.location;
  const { json, headers: rawHeaders, body: rawBody, ...rest } = init;
  const headers = new Headers(rawHeaders);
  let body = rawBody;
  if (json !== undefined) {
    if (!headers.has("content-type")) headers.set("content-type", "application/json");
    body = JSON.stringify(json);
  }

  let response: Response;
  try {
    response = await fetchImpl(url, {
      ...rest,
      headers,
      body,
      credentials: "same-origin",
    });
  } catch {
    return { ok: false, kind: "network" };
  }

  if (response.status === 401) {
    const next = `${loc.pathname}${loc.search}${loc.hash}`;
    loc.assign(`/admin/sign-in?next=${encodeURIComponent(next)}&reason=expired`);
    return { ok: false, kind: "unauthorized" };
  }

  let parsed: unknown;
  if (response.status !== 204) {
    const contentType = response.headers.get("content-type") ?? "";
    if (contentType.includes("application/json")) {
      try {
        parsed = await response.json();
      } catch {
        parsed = undefined;
      }
    }
  }

  if (response.ok) {
    return { ok: true, status: response.status, data: parsed as T };
  }

  const errObj =
    parsed && typeof parsed === "object" && "error" in parsed
      ? (parsed as { error?: { code?: unknown; message?: unknown } }).error
      : undefined;
  const code = typeof errObj?.code === "string" ? errObj.code : "unknown";
  const message =
    typeof errObj?.message === "string" ? errObj.message : response.statusText || "Request failed";

  if (response.status === 409 && code === "version_conflict") {
    return { ok: false, kind: "version_conflict", message };
  }
  if (response.status === 400 && code === "validation_failed") {
    return { ok: false, kind: "validation", fieldErrors: apiErrorToFieldErrors(parsed) };
  }
  if (response.status === 429) {
    return {
      ok: false,
      kind: "rate_limited",
      retryAfterSeconds: parseRetryAfter(response.headers.get("retry-after")),
    };
  }

  return { ok: false, kind: "error", status: response.status, code, message };
}

