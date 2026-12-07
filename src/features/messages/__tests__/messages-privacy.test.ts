import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import { createMessage } from "../server/inbox";
import { purgeBestEffort, resetPurgeThrottle } from "../server/purge";
import { MessagesStoreError } from "../server/errors";

const NAME = "Visitor Name Zq7";
const EMAIL = "visitor.zq7@example.com";
const BODY = "Private body text Zq7";

/** A driver error the way node-postgres reports a failing row: the values in `detail`. */
function pgErrorWithValues(): Error {
  return Object.assign(new Error(`new row violates check constraint: ${NAME}`), {
    code: "23514",
    detail: `Failing row contains (${NAME}, ${EMAIL}, ${BODY}).`,
  });
}

let logged: string[] = [];
beforeEach(() => {
  logged = [];
  resetPurgeThrottle();
  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    vi.spyOn(console, level).mockImplementation((...args: unknown[]) => {
      logged.push(
        args
          .map((arg) =>
            arg instanceof Error
              ? `${arg.message} ${JSON.stringify(arg)} ${String((arg as { cause?: unknown }).cause)}`
              : typeof arg === "string"
                ? arg
                : JSON.stringify(arg),
          )
          .join(" "),
      );
    });
  }
});
afterEach(() => {
  vi.restoreAllMocks();
});

const leaks = (text: string) => [NAME, EMAIL, BODY].filter((value) => text.includes(value));

describe("inbox privacy", () => {
  it("[MSG-012] a failing insert surfaces an error without the visitor's text, and nothing is logged with it", async () => {
    const db = {
      transaction: async () => {
        throw pgErrorWithValues();
      },
    } as unknown as Db;
    let thrown: unknown;
    try {
      await createMessage({ name: NAME, email: EMAIL, body: BODY, source: "section" }, { db });
    } catch (error) {
      thrown = error;
      // What an error handler would print.
      console.error("request failed", error);
    }
    expect(thrown).toBeInstanceOf(MessagesStoreError);
    expect((thrown as MessagesStoreError).sqlState).toBe("23514");
    expect((thrown as Error).cause).toBeUndefined();
    expect(leaks(`${(thrown as Error).message} ${JSON.stringify(thrown)}`)).toEqual([]);
    expect(leaks(logged.join("\n"))).toEqual([]);
  });

  it("[MSG-012] a refused submission answers field paths only, never the values, and logs nothing", async () => {
    const result = await createMessage(
      { name: `${NAME}\n`, email: `${EMAIL},x`, body: `${BODY}‮`, source: "section" },
      { db: {} as Db },
    );
    expect(result.ok).toBe(false);
    expect(leaks(JSON.stringify(result))).toEqual([]);
    expect(logged).toEqual([]);
  });

  it("[MSG-012] a failing purge logs only its SQLSTATE", async () => {
    const db = {
      select: () => {
        throw pgErrorWithValues();
      },
    } as unknown as Db;
    await expect(purgeBestEffort(new Date(), { db })).resolves.toBeUndefined();
    expect(logged).toEqual(["messages purge skipped (23514)"]);
  });
});
