import { describe, expect, it } from "vitest";
import { ADMIN_MOBILE_TABS, ADMIN_NAV_GROUPS, ADMIN_PRIMARY_ITEM } from "../lib/admin-nav";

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
});
