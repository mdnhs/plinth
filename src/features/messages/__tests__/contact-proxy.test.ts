import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

// The page is switched off: the status read answers `missing`. Anything below /contact never reads.
const pageOff = vi.fn(async () => ({ kind: "missing" as const }));

vi.mock("@/features/messages/proxy", async () => {
  const real =
    await vi.importActual<typeof import("../server/route-status")>("../server/route-status");
  return {
    contactRouteDecision: (pathname: string) => real.contactRouteDecision(pathname, pageOff),
  };
});
vi.mock("@/features/experience", () => ({ experienceRouteDecision: async () => null }));
vi.mock("@/features/projects/proxy", () => ({ projectRouteDecision: async () => null }));
vi.mock("@/features/admin-shell", () => ({
  ADMIN_PATH_HEADER: "x-plinth-admin-path",
  adminRedirect: () => null,
  resolveAdminSession: async () => null,
}));

const { proxy } = await import("../../../proxy");

const rewriteOf = async (path: string) =>
  (await proxy(new NextRequest(`https://site.example.test${path}`))).headers.get(
    "x-middleware-rewrite",
  );

describe("the /contact proxy", () => {
  it("[MSG-080] /contact/x and /contact with the page off answer the same 404 view (one rewrite target)", async () => {
    const nested = await rewriteOf("/contact/x");
    const off = await rewriteOf("/contact");
    expect(nested).toBe("https://site.example.test/_contact-not-found");
    expect(off).toBe(nested);
    // Only /contact itself read the status; the nested path is a 404 without a read.
    expect(pageOff).toHaveBeenCalledTimes(1);
  });
});
