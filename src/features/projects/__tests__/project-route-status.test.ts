import { PgDialect } from "drizzle-orm/pg-core";
import type { SQL } from "drizzle-orm";
import { describe, expect, it, vi } from "vitest";
import type { Db } from "@/server/db/client";
import { ROUTE_STATUS_DEADLINE_MS } from "@/server/db/route-status";
import {
  projectRouteDecision,
  projectRouteTarget,
  readProjectRouteStatus,
} from "../server/route-status";

describe("projects route status (proxy)", () => {
  it("[PRJ-070] only /projects and one-segment detail URLs are checked; the list OG image route is not", () => {
    expect(projectRouteTarget("/projects")).toEqual({ list: true });
    expect(projectRouteTarget("/projects/skyvoya")).toEqual({ slug: "skyvoya" });
    expect(projectRouteTarget("/projects/opengraph-image-1wkgc9")).toBeNull();
    expect(projectRouteTarget("/projects/skyvoya/opengraph-image-x94gyb")).toBeNull();
    expect(projectRouteTarget("/projectsx")).toBeNull();
    expect(projectRouteTarget("/")).toBeNull();
  });

  it("[PRJ-070] the decision follows the status read: pass, 308 to the current slug, or 404", async () => {
    const lookup = vi.fn();
    lookup.mockResolvedValueOnce({ kind: "pass" });
    expect(await projectRouteDecision("/projects", lookup)).toEqual({ kind: "pass" });
    lookup.mockResolvedValueOnce({ kind: "redirect", to: "skyvoya-travel" });
    expect(await projectRouteDecision("/projects/skyvoya", lookup)).toEqual({
      kind: "redirect",
      to: "skyvoya-travel",
    });
    lookup.mockResolvedValueOnce({ kind: "missing" });
    expect(await projectRouteDecision("/projects/nope", lookup)).toEqual({ kind: "missing" });
    expect(lookup).toHaveBeenLastCalledWith({ slug: "nope" });
    expect(await projectRouteDecision("/experience", lookup)).toBeNull();
  });

  it("[PRJ-070] a status read that throws lets the request through to the page (never a 500 or a false 404)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn().mockRejectedValue(new Error("connection refused"));
    expect(await projectRouteDecision("/projects", failing)).toEqual({ kind: "pass" });
    expect(await projectRouteDecision("/projects/skyvoya", failing)).toEqual({ kind: "pass" });
    // A malformed escape is not a lookup failure: no such project.
    expect(await projectRouteDecision("/projects/%E0%A4%A", failing)).toEqual({
      kind: "missing",
    });
    error.mockRestore();
  });

  it("[PRJ-070] a slug that cannot be a project slug is missing without a database read", async () => {
    const lookup = vi.fn().mockResolvedValue({ kind: "pass" });
    for (const junk of [
      "/projects/Skyvoya",
      "/projects/wp-login.php",
      `/projects/${"a".repeat(81)}`,
      "/projects/a--b",
    ]) {
      expect(await projectRouteDecision(junk, lookup)).toEqual({ kind: "missing" });
    }
    expect(lookup).not.toHaveBeenCalled();
    // A valid slug still reads, and a failing read still fails open.
    lookup.mockRejectedValueOnce(new Error("connection refused"));
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await projectRouteDecision("/projects/skyvoya-2", lookup)).toEqual({ kind: "pass" });
    expect(lookup).toHaveBeenCalledWith({ slug: "skyvoya-2" });
    error.mockRestore();
  });

  it("[PRJ-070] a status read slower than its deadline fails open instead of holding the request", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    // A fake slow query: it would answer "missing" after 5 s.
    const slow = vi.fn(
      () =>
        new Promise<{ kind: "missing" }>((resolve) =>
          setTimeout(() => resolve({ kind: "missing" }), 5000),
        ),
    );
    const started = Date.now();
    expect(await projectRouteDecision("/projects/skyvoya", slow, 50)).toEqual({ kind: "pass" });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(ROUTE_STATUS_DEADLINE_MS).toBe(1500);
    error.mockRestore();
  });

  it("[PRJ-070] the read sets a 1 s transaction-local statement timeout before its first query", async () => {
    const steps: string[] = [];
    const dialect = new PgDialect();
    const tx = {
      execute: async (query: SQL) => {
        steps.push(dialect.sqlToQuery(query).sql);
      },
      select: () => {
        steps.push("select");
        throw new Error("stop after the first query");
      },
    };
    const db = { transaction: async (fn: (t: typeof tx) => Promise<unknown>) => fn(tx) };
    await expect(readProjectRouteStatus(db as unknown as Db, { list: true })).rejects.toThrow(
      "stop after the first query",
    );
    expect(steps).toEqual(["set local statement_timeout = 1000", "select"]);
  });
});
