import { describe, expect, it, vi } from "vitest";
import { contactRouteDecision, contactRouteTarget } from "../server/route-status";

describe("contactRouteDecision", () => {
  it("[MSG-080] only /contact is checked; /contact/<anything> is a 404 without a read", async () => {
    expect(contactRouteTarget("/contact")).toBe("page");
    expect(contactRouteTarget("/contact/x")).toBe("missing");
    expect(contactRouteTarget("/contacts")).toBeNull();
    const lookup = vi.fn(async () => ({ kind: "pass" as const }));
    expect(await contactRouteDecision("/contact/x", lookup)).toEqual({ kind: "missing" });
    expect(await contactRouteDecision("/projects", lookup)).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
    expect(await contactRouteDecision("/contact", lookup)).toEqual({ kind: "pass" });
  });

  it("[MSG-080] a failing or slow read serves the page (fail open)", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(
      await contactRouteDecision("/contact", async () => {
        throw new Error("down");
      }),
    ).toEqual({ kind: "pass" });
    expect(await contactRouteDecision("/contact", () => new Promise(() => {}), 5)).toEqual({
      kind: "pass",
    });
    spy.mockRestore();
  });
});
