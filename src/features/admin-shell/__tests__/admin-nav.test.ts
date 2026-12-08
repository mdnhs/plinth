import { describe, expect, it } from "vitest";
import {
  ADMIN_JUMP_TARGETS,
  ADMIN_MOBILE_TABS,
  ADMIN_NAV_GROUPS,
  ADMIN_PRIMARY_ITEM,
  breadcrumbForPath,
  isRootMobilePath,
  mobileTabIdForPath,
  mobileTitleForPath,
  mobileTrailingForPath,
} from "../lib/admin-nav";

// Icons of the sidebar items in Figma `89:893` (e.g. Nav / SEO `2090:16643` uses Icon / search-01 `84:704`) and of
// the tab bar `107:4777`. The pixel test of the gallery sidebar renders this same config.
describe("admin navigation config", () => {
  it("[ADM-011] uses the Figma sidebar icons, SEO included (search-01, as in every admin frame)", () => {
    expect(
      [ADMIN_PRIMARY_ITEM, ...ADMIN_NAV_GROUPS.flatMap((g) => g.items)].map((i) => [
        i.label,
        i.icon,
      ]),
    ).toEqual([
      ["Overview", "dashboard-square-01"],
      ["Profile & hero", "user"],
      ["Experience", "briefcase-01"],
      ["Projects", "code-folder"],
      ["Education", "mortarboard-01"],
      ["Tech stack", "code"],
      ["Blog", "note-edit"],
      // Undrawn in `89:893` (OD-231): the Testimonials slice adds it last in CONTENT (TST-052).
      ["Testimonials", "quote-down"],
      ["Messages", "inbox"],
      ["Sections & layout", "layers-01"],
      ["Pages", "file-01"],
      ["SEO", "search-01"],
      ["Settings", "settings-01"],
    ]);
  });

  it("[ADM-015] uses the Figma tab bar icons", () => {
    expect(ADMIN_MOBILE_TABS.map((t) => t.icon)).toEqual([
      "dashboard-square-01",
      "layers-01",
      "inbox",
      "settings-01",
    ]);
  });

  it("[TST-052] the CONTENT group ends with Testimonials linking /admin/testimonials, in the Content tab", () => {
    const content = ADMIN_NAV_GROUPS[0]!;
    expect(content.label).toBe("Content");
    expect(content.items.at(-1)).toEqual({
      label: "Testimonials",
      icon: "quote-down",
      href: "/admin/testimonials",
    });
    expect(content.items.at(-2)?.label).toBe("Blog");
    expect(mobileTabIdForPath("/admin/testimonials")).toBe("content");
    expect(breadcrumbForPath("/admin/testimonials")).toEqual({
      section: "Content",
      page: "Testimonials",
    });
  });

  it("[TST-050] the mobile app bar's + on /admin/testimonials opens the editor sheet in place", () => {
    expect(mobileTrailingForPath("/admin/testimonials")).toEqual({
      label: "Add testimonial",
      icon: "plus-sign",
      href: "/admin/testimonials?edit=new",
    });
  });

  it("[MSG-086] the admin search lists the Messages page once and no message content", () => {
    const hits = ADMIN_JUMP_TARGETS.filter((t) => t.href.startsWith("/admin/messages"));
    expect(hits).toEqual([expect.objectContaining({ label: "Messages", href: "/admin/messages" })]);
  });

  it("[MSG-065] the Inbox root app bar on /admin/messages is titled Messages", () => {
    expect(isRootMobilePath("/admin/messages")).toBe(true);
    expect(breadcrumbForPath("/admin/messages").page).toBe("Messages");
    expect(mobileTitleForPath("/admin/messages")).toBe("Messages");
  });
});
