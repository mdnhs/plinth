import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import { RevalidateFailedError } from "../cache/commit";
import { StorageNotConfiguredError, VersionConflictError } from "../errors";
import type { AppEnv } from "./types";

/** The single API error shape: `{ error: { code, message, requestId, ...extra } }`. */
export function apiError(
  c: Context<AppEnv>,
  status: ContentfulStatusCode,
  code: string,
  message: string,
  extra?: Record<string, unknown>,
) {
  return c.json(
    { error: { code, message, requestId: c.get("requestId") ?? null, ...extra } },
    status,
  );
}

const CLIENT_ERROR_CODES: Record<number, string> = {
  401: "unauthorized",
  403: "forbidden",
  404: "not_found",
  413: "payload_too_large",
  429: "rate_limited",
};

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  apiError(c, 404, "not_found", "Not found");

export const errorHandler: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof HTTPException && error.status >= 400 && error.status < 500) {
    // Client mistakes (e.g. malformed JSON); never forward the library message.
    const code = CLIENT_ERROR_CODES[error.status] ?? "bad_request";
    return apiError(c, error.status as ContentfulStatusCode, code, "Request failed");
  }
  if (error instanceof VersionConflictError) {
    // Nothing was written; the client reloads and retries with the current version.
    return apiError(
      c,
      409,
      "version_conflict",
      "This was changed elsewhere. Reload and try again.",
    );
  }
  if (error instanceof StorageNotConfiguredError) {
    return apiError(c, 409, "storage_not_configured", error.message);
  }
  if (error instanceof RevalidateFailedError) {
    // The write stands; only the cache refresh failed, so the client should retry.
    return apiError(
      c,
      500,
      "revalidate_failed",
      "Your change was saved but the refresh failed. Please retry.",
    );
  }
  // The cause is logged with the request id; the client sees neither stack nor message.
  console.error("api error", c.get("requestId"), error);
  return apiError(c, 500, "internal", "Internal error");
};
