import { readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ADMIN_PAGE_ROUTES, isAdminPagePath } from "../lib/admin-routes";
import { breadcrumbForPath } from "../lib/admin-nav";

/** The page routes of the admin folders: route groups dropped, the catch-all 404 left out. */
function routesOnDisk(): string[] {
  const root = join(process.cwd(), "src/app/(admin)/admin");
  return (readdirSync(root, { recursive: true }) as string[])
    .filter((file) => file.endsWith("page.tsx") && !file.includes("[..."))
    .map((file) =>
      `/admin/${file}`
        .replace(/\/page\.tsx$/, "")
        .split("/")
        .filter((segment) => !/^\(.+\)$/.test(segment))
        .join("/"),
    )
    .sort();
}

describe("admin route table", () => {
  it("[PGS-075] lists exactly the admin page routes on disk", () => {
    expect([...ADMIN_PAGE_ROUTES].sort()).toEqual(routesOnDisk());
  });

  it("[PGS-075] tells admin pages from unknown admin paths", () => {
    expect(isAdminPagePath("/admin")).toBe(true);
    expect(isAdminPagePath("/admin/")).toBe(true);
    expect(isAdminPagePath("/admin/experience/abc-123")).toBe(true);
    expect(isAdminPagePath("/admin/projects/new")).toBe(true);
    expect(isAdminPagePath("/admin/nope")).toBe(false);
    expect(isAdminPagePath("/admin/experience/abc/edit")).toBe(false);
    expect(isAdminPagePath("/admin/pages/contact")).toBe(false);
  });

  it("[PGS-075] the breadcrumb of an unknown admin path reads Admin / Not found", () => {
    expect(breadcrumbForPath("/admin/nope")).toEqual({ section: "Admin", page: "Not found" });
    expect(breadcrumbForPath("/admin")).toEqual({ section: "Admin", page: "Overview" });
  });
});
