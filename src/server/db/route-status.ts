import { sql } from "drizzle-orm";
import type { Db } from "./client";

/**
 * Shared helpers of the proxy's route status reads (EXP-069; reused by every feature whose public URLs the proxy
 * checks). Each feature keeps its own decision; these only bound how long a read may take, so a slow or unreachable
 * database never blocks a public page.
 */

/** Server-side cap on each statement of the proxy's status read; Postgres cancels it past this (SQLSTATE 57014). */
export const ROUTE_STATUS_STATEMENT_TIMEOUT_MS = 1000;
/**
 * Overall client-side deadline for the proxy's status read, including waiting for a pooled connection (the pool's
 * own connect timeout is 5 s). Past it the proxy fails open, so a slow or unreachable database adds at most this.
 */
export const ROUTE_STATUS_DEADLINE_MS = 1500;

export type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Runs `fn` in a transaction with `SET LOCAL statement_timeout`, so the server cancels a slow statement and frees the
 * connection. The setting is transaction-local: it never leaks to other users of the pooled connection (safe with the
 * Neon pooler in transaction mode).
 */
export async function withStatementTimeout<T>(
  db: Db,
  ms: number,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  const timeout = Math.max(1, Math.floor(ms));
  return db.transaction(async (tx) => {
    await tx.execute(sql.raw(`set local statement_timeout = ${timeout}`));
    return fn(tx);
  });
}

/** The error `withDeadline` rejects with when the promise did not settle in time. */
export class DeadlineExceededError extends Error {
  constructor(
    readonly ms: number,
    what: string,
  ) {
    super(`${what} exceeded ${ms} ms`);
    this.name = "DeadlineExceededError";
  }
}

/**
 * Settles like `promise`, or rejects with `DeadlineExceededError` once `ms` have passed (the timer is cleared either
 * way). Callers catch the rejection to fail open: the proxy lets the request through to the page, which keeps its own
 * notFound() / redirect backstop.
 */
export async function withDeadline<T>(
  promise: Promise<T>,
  ms: number,
  what = "route status read",
): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new DeadlineExceededError(ms, what)), ms);
  });
  try {
    return await Promise.race([promise, deadline]);
  } finally {
    clearTimeout(timer);
  }
}
