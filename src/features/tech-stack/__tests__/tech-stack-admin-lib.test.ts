import { describe, expect, it } from "vitest";
import {
  SCROLL_SPEED_OPTIONS,
  countDirtyFields,
  emptyTechnologyForm,
  formFromTechnology,
  groupDeleteDescription,
  missingLogosBanner,
  preselectedGroup,
  sheetUrlChange,
  tileLabel,
  validateGroupName,
  validateTechnologyForm,
} from "../lib/admin";
import type { AdminGroup, AdminTechnology } from "../schemas/tech-stack";

const G1 = "00000000-0000-4000-8000-000000000001";
const G2 = "00000000-0000-4000-8000-000000000002";
const LOGO = "uploads/2026/00000000-0000-4000-8000-0000000000aa-w256.webp";

let n = 0;
function tech(name: string, patch: Partial<AdminTechnology> = {}): AdminTechnology {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-0000000001${String(n).padStart(2, "0")}`,
    groupId: G1,
    name,
    monogram: "",
    logoKey: null,
    logo: null,
    visible: true,
    position: n,
    version: 1,
    updatedAt: "2026-12-07T00:00:00.000Z",
    ...patch,
  };
}

function group(id: string, position: number, technologies: AdminTechnology[]): AdminGroup {
  return { id, name: `Group ${position}`, position, version: 1, technologies };
}

describe("missingLogosBanner", () => {
  it("[TEC-030] three visible technologies without a logo: plural title and the drawn names line", () => {
    const banner = missingLogosBanner([
      group(G1, 0, [tech("Next.js"), tech("React", { logoKey: LOGO })]),
      group(G2, 1, [tech("Node.js"), tech("PostgreSQL")]),
    ]);
    expect(banner?.title).toBe("3 technologies are missing a logo");
    expect(banner?.description).toBe(
      "Next.js, Node.js and PostgreSQL show initials on the site until you upload an SVG.",
    );
    expect(banner?.first.name).toBe("Next.js");
  });

  it("[TEC-030] one technology without a logo: singular title and 'shows'", () => {
    const banner = missingLogosBanner([group(G1, 0, [tech("Next.js")])]);
    expect(banner?.title).toBe("1 technology is missing a logo");
    expect(banner?.description).toBe("Next.js shows initials on the site until you upload an SVG.");
  });

  it("[TEC-030] more than three names read 'and N more'", () => {
    const banner = missingLogosBanner([
      group(
        G1,
        0,
        ["A", "B", "C", "D", "E"].map((name) => tech(name)),
      ),
    ]);
    expect(banner?.description).toBe(
      "A, B, C and 2 more show initials on the site until you upload an SVG.",
    );
  });

  it("[TEC-030] no banner when every visible technology has a logo", () => {
    expect(missingLogosBanner([group(G1, 0, [tech("React", { logoKey: LOGO })])])).toBeNull();
    expect(missingLogosBanner([])).toBeNull();
  });

  it("[TEC-032] a hidden technology without a logo is not counted in the banner", () => {
    const banner = missingLogosBanner([
      group(G1, 0, [tech("Next.js", { visible: false }), tech("Node.js")]),
    ]);
    expect(banner?.title).toBe("1 technology is missing a logo");
    expect(banner?.first.name).toBe("Node.js");
    expect(missingLogosBanner([group(G1, 0, [tech("Next.js", { visible: false })])])).toBeNull();
  });
});

describe("technology form", () => {
  it("[TEC-043] counts the changed fields against the loaded values", () => {
    const loaded = formFromTechnology(tech("React", { groupId: G1, logoKey: LOGO }));
    expect(countDirtyFields(loaded, loaded)).toBe(0);
    expect(countDirtyFields({ ...loaded, name: "React 19" }, loaded)).toBe(1);
    expect(
      countDirtyFields(
        { ...loaded, name: "React 19", groupId: G2, logoKey: null, monogram: "Rx", visible: false },
        loaded,
      ),
    ).toBe(5);
  });

  it("[TEC-041] client validation uses the shared schema: an empty name, in the sheet's field order", () => {
    const result = validateTechnologyForm({ ...emptyTechnologyForm(G1), monogram: "ABCD" });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors)).toEqual(["name", "monogram"]);
    expect(result.errors.name).toBe("Enter a name");
    const ok = validateTechnologyForm({ ...emptyTechnologyForm(G1), name: "  React  " });
    expect(ok).toEqual({
      ok: true,
      input: { name: "React", groupId: G1, monogram: "", logoKey: null, visible: true },
    });
  });

  it("[TEC-036] group names are trimmed and refused when empty or over 40 code points", () => {
    expect(validateGroupName("  Frontend ")).toEqual({ ok: true, name: "Frontend" });
    expect(validateGroupName("   ").ok).toBe(false);
    expect(validateGroupName("ক".repeat(40)).ok).toBe(true);
    expect(validateGroupName("x".repeat(41)).ok).toBe(false);
  });
});

describe("labels", () => {
  it("[TEC-085] tiles are named 'Edit <name>' and 'Edit <name>, no logo' (', hidden' for a hidden one)", () => {
    expect(tileLabel({ name: "React", logoKey: LOGO, visible: true })).toBe("Edit React");
    expect(tileLabel({ name: "Next.js", logoKey: null, visible: true })).toBe(
      "Edit Next.js, no logo",
    );
    expect(tileLabel({ name: "Next.js", logoKey: null, visible: false })).toBe(
      "Edit Next.js, no logo, hidden",
    );
  });

  it("[TEC-036] the group delete text counts the technologies, or says the group is empty", () => {
    expect(groupDeleteDescription(0)).toBe("This group is empty.");
    expect(groupDeleteDescription(1)).toBe(
      "Its 1 technology is removed from the site and the admin. This can't be undone.",
    );
    expect(groupDeleteDescription(5)).toBe(
      "Its 5 technologies are removed from the site and the admin. This can't be undone.",
    );
  });

  it("[TEC-033] the Scroll speed options read 'Slow (40s per loop)', 'Medium (25s per loop)', 'Fast (15s per loop)'", () => {
    expect(SCROLL_SPEED_OPTIONS.map((o) => o.label)).toEqual([
      "Slow (40s per loop)",
      "Medium (25s per loop)",
      "Fast (15s per loop)",
    ]);
  });

  it("[TEC-038] a new technology joins the ?group= group when known, else the first group", () => {
    const groups = [{ id: G1 }, { id: G2 }];
    expect(preselectedGroup(groups, G2)).toBe(G2);
    expect(preselectedGroup(groups, "00000000-0000-4000-8000-0000000000ff")).toBe(G1);
    expect(preselectedGroup(groups, null)).toBe(G1);
    expect(preselectedGroup([], null)).toBeNull();
  });
});

describe("sheet URL sync", () => {
  const base = {
    lastWritten: "tech-1" as string | null,
    written: new Set<string | null>([null, "tech-1"]),
    popped: false,
    sinceRefreshMs: 500,
  };

  it("[TEC-038] a stale ?edit change from a refresh that started before the latest open is ignored and our URL restored", () => {
    // Save #1 closed the sheet (null), the owner reopened at once (tech-1); the refresh of save #1 lands with null.
    expect(sheetUrlChange({ ...base, incoming: null })).toBe("restore");
    // And the other way: the sheet was closed (null) and a refresh re-applies the id it started with.
    expect(sheetUrlChange({ ...base, lastWritten: null, incoming: "tech-1" })).toBe("restore");
  });

  it("[TEC-038] Back and Forward (popstate), our own writes, new values and old refreshes are applied", () => {
    expect(sheetUrlChange({ ...base, incoming: "tech-1" })).toBe("none");
    expect(sheetUrlChange({ ...base, incoming: null, popped: true })).toBe("apply");
    expect(sheetUrlChange({ ...base, incoming: "tech-2" })).toBe("apply");
    expect(sheetUrlChange({ ...base, incoming: null, sinceRefreshMs: 60_000 })).toBe("apply");
  });
});
