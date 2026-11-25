import type { Context, ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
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

export const notFoundHandler: NotFoundHandler<AppEnv> = (c) =>
  apiError(c, 404, "not_found", "Not found");

export const errorHandler: ErrorHandler<AppEnv> = (error, c) => {
  if (error instanceof HTTPException && error.status >= 400 && error.status < 500) {
    // Client mistakes (e.g. malformed JSON); never forward the library message.
    return apiError(c, error.status as ContentfulStatusCode, "bad_request", "Bad request");
  }
  // The cause is logged with the request id; the client sees neither stack nor message.
  console.error("api error", c.get("requestId"), error);
  return apiError(c, 500, "internal", "Internal error");
};
