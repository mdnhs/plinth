import type { ErrorHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import { RevalidateFailedError } from "@/server/cache/commit";
import { StorageNotConfiguredError, VersionConflictError } from "@/server/errors";
import { apiError, errorHandler, type AppEnv } from "@/server/middleware";
import { pgCode } from "../server/errors";

const SAFE_NAME = /^[A-Za-z]{1,40}$/u;
const SQLSTATE = /^[0-9A-Z]{5}$/u;

/**
 * The messages routes' error handler (MSG-012, MSG-026): client errors and the known platform errors keep the shared
 * mapping; anything else answers 500 `internal` and logs one line with the request id, the error's class name and
 * the SQLSTATE only. The error object is never logged: its message, `cause` or a driver's `detail` can hold a
 * submitted name, email or body.
 */
export const messagesErrorHandler: ErrorHandler<AppEnv> = (error, c) => {
  if (
    (error instanceof HTTPException && error.status < 500) ||
    error instanceof VersionConflictError ||
    error instanceof StorageNotConfiguredError ||
    error instanceof RevalidateFailedError
  ) {
    return errorHandler(error, c);
  }
  const name = SAFE_NAME.test(error.name) ? error.name : "Error";
  const state = pgCode(error);
  const code = state && SQLSTATE.test(state) ? state : undefined;
  console.error(
    `messages api error ${c.get("requestId") ?? "-"} ${name}${code ? ` (${code})` : ""}`,
  );
  return apiError(c, 500, "internal", "Internal error");
};
