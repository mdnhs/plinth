import { describe, expect, it, vi } from "vitest";
import { ROUTE_STATUS_DEADLINE_MS } from "@/server/db/route-status";
import { experienceRouteDecision, experienceRouteTarget } from "../server/route-status";

describe("experience route status (proxy)", () => {
  it("[EXP-069] only /experience and one-segment detail URLs are checked; the list OG image route is not", () => {
    expect(experienceRouteTarget("/experience")).toEqual({ list: true });
    expect(experienceRouteTarget("/experience/kestrel-labs")).toEqual({ slug: "kestrel-labs" });
    expect(experienceRouteTarget("/experience/opengraph-image-1wkgc9")).toBeNull();
    expect(experienceRouteTarget("/experience/kestrel-labs/opengraph-image-x94gyb")).toBeNull();
    expect(experienceRouteTarget("/")).toBeNull();
  });

  it("[EXP-069] the decision follows the status read: pass, 308 to the current slug, or 404", async () => {
    const lookup = vi.fn();
    lookup.mockResolvedValueOnce({ kind: "pass" });
    expect(await experienceRouteDecision("/experience", lookup)).toEqual({ kind: "pass" });
    lookup.mockResolvedValueOnce({ kind: "redirect", to: "kestrel-labs" });
    expect(await experienceRouteDecision("/experience/kestrel-old", lookup)).toEqual({
      kind: "redirect",
      to: "kestrel-labs",
    });
    lookup.mockResolvedValueOnce({ kind: "missing" });
    expect(await experienceRouteDecision("/experience/nope", lookup)).toEqual({ kind: "missing" });
    expect(lookup).toHaveBeenLastCalledWith({ slug: "nope" });
  });

  it("[EXP-069] a failing status read lets the request through to the page (never a 500 or a false 404)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn().mockRejectedValue(new Error("connection refused"));
    expect(await experienceRouteDecision("/experience", failing)).toEqual({ kind: "pass" });
    expect(await experienceRouteDecision("/experience/kestrel-labs", failing)).toEqual({
      kind: "pass",
    });
    // A malformed escape is not a lookup failure: no such role.
    expect(await experienceRouteDecision("/experience/%E0%A4%A", failing)).toEqual({
      kind: "missing",
    });
    error.mockRestore();
  });

  it("[EXP-069] a status read that hangs past its deadline fails open instead of holding the request", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const hanging = vi.fn(() => new Promise<never>(() => {}));
    const started = Date.now();
    expect(await experienceRouteDecision("/experience/kestrel-labs", hanging, 50)).toEqual({
      kind: "pass",
    });
    expect(Date.now() - started).toBeLessThan(1000);
    expect(ROUTE_STATUS_DEADLINE_MS).toBeLessThanOrEqual(2000);
    error.mockRestore();
  });
});
