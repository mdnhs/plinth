import { describe, expect, it } from "vitest";
import { SECTION_META, listIntroOf, navLabelOf } from "../lib/section-meta";

describe("section nav label", () => {
  it("[TEC-060] the Tech stack navbar item reads Stack while the admin label stays Tech stack", () => {
    expect(navLabelOf(SECTION_META.stack)).toBe("Stack");
    expect(SECTION_META.stack.label).toBe("Tech stack");
    expect(SECTION_META.stack.shortLabel).toBe("Tech stack");
  });

  it("[TEC-060] sections without a navLabel keep their short label (Experience, Projects, Education)", () => {
    for (const type of ["experience", "projects", "education"] as const) {
      expect(SECTION_META[type].navLabel).toBeUndefined();
      expect(navLabelOf(SECTION_META[type])).toBe(SECTION_META[type].shortLabel);
    }
    expect(SECTION_META.experience.shortLabel).toBe("Experience");
    expect(SECTION_META.projects.shortLabel).toBe("Projects");
    expect(SECTION_META.education.shortLabel).toBe("Education");
  });
});

describe("section list intro", () => {
  it("[BLG-064] the /blog lead is the entry's listIntro, falling back to its intro (OD-206)", () => {
    expect(listIntroOf({ intro: "Home intro.", listIntro: "List intro." })).toBe("List intro.");
    expect(listIntroOf({ intro: "Home intro." })).toBe("Home intro.");
    expect(listIntroOf({})).toBeUndefined();
  });
});
