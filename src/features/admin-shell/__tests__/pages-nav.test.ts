import { describe, expect, it } from "vitest";
import {
  ADMIN_JUMP_TARGETS,
  ADMIN_NAV_GROUPS,
  breadcrumbForPath,
  hidesMobileTabBar,
  mobileBackHrefForPath,
  mobileTabIdForPath,
  mobileTitleForPath,
} from "../lib/admin-nav";
import { ADMIN_PAGE_KEYS, isAdminPagePath } from "../lib/admin-routes";
import { PAGE_KEYS } from "@/features/pages";

describe("Pages in the admin navigation", () => {
  it("[PGS-030] the SITE group reads Sections & layout, Pages, SEO, Settings", () => {
    const site = ADMIN_NAV_GROUPS.find((g) => g.label === "Site")!;
    expect(site.items.map((i) => [i.label, i.icon, i.href])).toEqual([
      ["Sections & layout", "layers-01", "/admin/sections"],
      ["Pages", "file-01", "/admin/pages"],
      ["SEO", "search-01", "/admin/seo"],
      ["Settings", "settings-01", "/admin/settings"],
    ]);
  });

  it("[PGS-030] the breadcrumb reads Site / Pages and Site / Pages / <Page>", () => {
    expect(breadcrumbForPath("/admin/pages")).toEqual({ section: "Site", page: "Pages" });
    expect(breadcrumbForPath("/admin/pages/about")).toEqual({
      section: "Site / Pages",
      page: "About",
    });
    expect(breadcrumbForPath("/admin/pages/privacy").page).toBe("Privacy Policy");
    expect(breadcrumbForPath("/admin/pages/not_found").page).toBe("Not found page");
  });

  it("[PGS-037] an unknown page key is the admin 404, not a Pages screen", () => {
    expect(isAdminPagePath("/admin/pages")).toBe(true);
    for (const key of PAGE_KEYS) expect(isAdminPagePath(`/admin/pages/${key}`)).toBe(true);
    expect(isAdminPagePath("/admin/pages/contact")).toBe(false);
    expect(isAdminPagePath("/admin/pages/about/x")).toBe(false);
    expect(breadcrumbForPath("/admin/pages/contact")).toEqual({
      section: "Admin",
      page: "Not found",
    });
    expect([...ADMIN_PAGE_KEYS]).toEqual([...PAGE_KEYS]);
  });

  it("[PGS-050] the mobile Pages screens live under the Site tab; an editor goes back to the list", () => {
    expect(mobileTabIdForPath("/admin/pages")).toBe("site");
    expect(mobileBackHrefForPath("/admin/pages")).toBe("/admin/site");
    expect(mobileTitleForPath("/admin/pages")).toBe("Pages");
  });

  it("[PGS-051] a mobile page editor docks the action bar and goes back to Pages", () => {
    expect(mobileTitleForPath("/admin/pages/terms")).toBe("Terms");
    expect(mobileBackHrefForPath("/admin/pages/terms")).toBe("/admin/pages");
    expect(hidesMobileTabBar("/admin/pages/terms")).toBe(true);
    expect(hidesMobileTabBar("/admin/pages")).toBe(false);
  });

  it("[PGS-104] the global search finds Pages through the nav item only", () => {
    const hits = ADMIN_JUMP_TARGETS.filter((t) => t.label.toLowerCase().includes("page"));
    expect(hits.map((t) => [t.label, t.href, t.section])).toEqual([
      ["Pages", "/admin/pages", "Site"],
    ]);
  });
});
