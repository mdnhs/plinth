import type { MiddlewareHandler } from "hono";
import type { AppEnv } from "./types";

const VALID_ID = /^[A-Za-z0-9_-]{8,64}$/;

/** Reuses a valid incoming `x-request-id`, otherwise generates one; echoes it on every response. */
export function requestId(): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const incoming = c.req.header("x-request-id");
    const id = incoming && VALID_ID.test(incoming) ? incoming : crypto.randomUUID();
    c.set("requestId", id);
    // Set before `next()` so responses built by onError/notFound carry it too.
    c.header("x-request-id", id);
    await next();
  };
}
