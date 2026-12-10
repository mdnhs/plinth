import { describe, expect, it, vi } from "vitest";
import { blogRouteDecision, blogRouteTarget, routeDecisionOf } from "../server/route-status";

const NOW = new Date("2026-12-08T10:00:00Z");
const past = new Date("2026-12-08T09:59:00Z");
const future = new Date("2026-12-08T10:01:00Z");

describe("blog route status (proxy)", () => {
  it("[BLG-071] only one-segment post URLs are checked; /blog itself and the OG image routes are not", () => {
    expect(blogRouteTarget("/blog/hello-world")).toEqual({ slug: "hello-world" });
    expect(blogRouteTarget("/blog")).toBeNull();
    expect(blogRouteTarget("/blog/opengraph-image-1wkgc9")).toBeNull();
    expect(blogRouteTarget("/blog/hello/opengraph-image-x94gyb")).toBeNull();
    expect(blogRouteTarget("/blogs/x")).toBeNull();
    expect(blogRouteTarget("/blog/%E0%A4%A")).toBe("malformed");
  });

  it("[BLG-071] the decision follows the status read: pass, 308 to the current slug, or 404", async () => {
    const lookup = vi.fn();
    lookup.mockResolvedValueOnce({ kind: "pass" });
    expect(await blogRouteDecision("/blog/a", lookup)).toEqual({ kind: "pass" });
    lookup.mockResolvedValueOnce({ kind: "redirect", to: "b" });
    expect(await blogRouteDecision("/blog/a", lookup)).toEqual({ kind: "redirect", to: "b" });
    lookup.mockResolvedValueOnce({ kind: "missing" });
    expect(await blogRouteDecision("/blog/nope", lookup)).toEqual({ kind: "missing" });
    expect(lookup).toHaveBeenLastCalledWith("nope");
    expect(await blogRouteDecision("/projects/a", lookup)).toBeNull();
  });

  it("[BLG-071] a failing or slow status read lets the request through (fail open)", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const failing = vi.fn().mockRejectedValue(new Error("connection refused"));
    expect(await blogRouteDecision("/blog/a", failing)).toEqual({ kind: "pass" });
    const slow = vi.fn(() => new Promise<never>(() => {}));
    expect(await blogRouteDecision("/blog/a", slow, 5)).toEqual({ kind: "pass" });
    error.mockRestore();
  });

  it("[BLG-071] a segment that can never be a slug is a 404 without a database read", async () => {
    const lookup = vi.fn().mockResolvedValue({ kind: "pass" });
    for (const junk of [
      "/blog/Hello",
      "/blog/wp-login.php",
      `/blog/${"a".repeat(81)}`,
      "/blog/a--b",
    ])
      expect(await blogRouteDecision(junk, lookup)).toEqual({ kind: "missing" });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("[BLG-008] the proxy decision uses the visibility rule: draft, future and missing are 404, due is live", () => {
    const decide = (
      live: Parameters<typeof routeDecisionOf>[0],
      moved: Parameters<typeof routeDecisionOf>[1],
    ) => routeDecisionOf(live, moved, "slug", NOW);
    expect(decide({ status: "published", scheduledAt: null }, null)).toEqual({ kind: "pass" });
    expect(decide({ status: "scheduled", scheduledAt: past }, null)).toEqual({ kind: "pass" });
    expect(decide({ status: "scheduled", scheduledAt: future }, null)).toEqual({ kind: "missing" });
    expect(decide({ status: "draft", scheduledAt: null }, null)).toEqual({ kind: "missing" });
    expect(decide(null, null)).toEqual({ kind: "missing" });
    // An old slug: 308 only while its post is public.
    const moved = (status: string, scheduledAt: Date | null) => ({
      slug: "new",
      status,
      scheduledAt,
    });
    expect(decide(null, moved("published", null))).toEqual({ kind: "redirect", to: "new" });
    expect(decide(null, moved("scheduled", past))).toEqual({ kind: "redirect", to: "new" });
    expect(decide(null, moved("scheduled", future))).toEqual({ kind: "missing" });
    expect(decide(null, moved("draft", null))).toEqual({ kind: "missing" });
    // A live post wins over a redirect of the same slug.
    expect(decide({ status: "published", scheduledAt: null }, moved("published", null))).toEqual({
      kind: "pass",
    });
  });
});
