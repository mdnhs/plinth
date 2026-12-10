import { describe, expect, it } from "vitest";
import { adminRedirect, safeAdminNext } from "../lib/admin-redirect";

const owner = { state: "owner", owner: { id: "u1", email: "o@example.test" } } as const;
const pending = { state: "two_factor_pending" } as const;
const signedOut = { state: "signed_out" } as const;

describe("safeAdminNext", () => {
  it.each([
    ["/admin", "/admin"],
    ["/admin/", "/admin/"],
    ["/admin/settings", "/admin/settings"],
    ["/admin/settings?tab=seo#seo", "/admin/settings?tab=seo#seo"],
  ])("[ADM-004] accepts the same-origin admin path %s", (raw, expected) => {
    expect(safeAdminNext(raw)).toBe(expected);
  });

  it.each([
    "//evil.example/admin",
    "/admin//evil.example",
    "https://evil.example/admin",
    "http:/admin",
    "javascript:alert(1)",
    "/\\evil.example",
    "/admin\\..\\evil",
    "/administrator",
    "/admin-x",
    "/",
    "/dev/components",
    "admin",
    "/admin/../dev",
    "/admin/%2e%2e/dev",
    "/admin\n/x",
    " /admin",
    "",
    "/admin/sign-in",
    "/admin/sign-in/code?next=/admin",
  ])("[ADM-004] rejects %j and falls back to /admin", (raw) => {
    expect(safeAdminNext(raw)).toBe("/admin");
  });

  it("[ADM-004] falls back for a missing or non-string value", () => {
    expect(safeAdminNext(null)).toBe("/admin");
    expect(safeAdminNext(undefined)).toBe("/admin");
    expect(safeAdminNext(["/admin/seo"])).toBe("/admin");
  });
});

describe("adminRedirect", () => {
  it("[ADM-004] a signed-out request to a shell route goes to sign-in with the path as next", () => {
    expect(adminRedirect("/admin", "", signedOut)).toBe("/admin/sign-in?next=%2Fadmin");
    expect(adminRedirect("/admin/settings", "?tab=seo", signedOut)).toBe(
      "/admin/sign-in?next=%2Fadmin%2Fsettings%3Ftab%3Dseo",
    );
  });

  it("[ADM-004] the owner passes every shell route", () => {
    expect(adminRedirect("/admin", "", owner)).toBeNull();
    expect(adminRedirect("/admin/sections", "", owner)).toBeNull();
  });

  it("[ADM-005] a pending two-step challenge on a shell route goes to the code page, keeping next", () => {
    expect(adminRedirect("/admin/seo", "", pending)).toBe(
      "/admin/sign-in/code?next=%2Fadmin%2Fseo",
    );
  });

  it("[ADM-005] the code page without a pending challenge goes back to sign-in", () => {
    expect(adminRedirect("/admin/sign-in/code", "", signedOut)).toBe("/admin/sign-in");
    expect(adminRedirect("/admin/sign-in/code", "?next=%2Fadmin%2Fseo", signedOut)).toBe(
      "/admin/sign-in?next=%2Fadmin%2Fseo",
    );
    expect(adminRedirect("/admin/sign-in/code", "", pending)).toBeNull();
  });

  it("[ADM-005] sign-in stays reachable while signed out or with a pending challenge", () => {
    expect(adminRedirect("/admin/sign-in", "", signedOut)).toBeNull();
    expect(adminRedirect("/admin/sign-in", "?reason=expired", pending)).toBeNull();
  });

  it("[ADM-006] a signed-in owner on sign-in or the code page goes to the validated next or /admin", () => {
    expect(adminRedirect("/admin/sign-in", "", owner)).toBe("/admin");
    expect(adminRedirect("/admin/sign-in", "?next=%2Fadmin%2Fsettings", owner)).toBe(
      "/admin/settings",
    );
    expect(adminRedirect("/admin/sign-in/code", "?next=%2Fadmin%2Fseo", owner)).toBe("/admin/seo");
    expect(adminRedirect("/admin/sign-in", "?next=%2F%2Fevil.example", owner)).toBe("/admin");
    expect(adminRedirect("/admin/sign-in", "?next=https%3A%2F%2Fevil.example", owner)).toBe(
      "/admin",
    );
    // A next that points back at sign-in would loop; it falls back to /admin.
    expect(adminRedirect("/admin/sign-in", "?next=%2Fadmin%2Fsign-in", owner)).toBe("/admin");
  });
});
