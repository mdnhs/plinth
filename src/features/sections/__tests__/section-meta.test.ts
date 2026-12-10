import { describe, expect, it } from "vitest";
import {
  SECTION_META,
  isInNav,
  listIntroOf,
  navLabelOf,
  navbarSectionsOf,
} from "../lib/section-meta";
import { sectionTypes } from "../schemas/sections";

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

describe("section inNav", () => {
  it("[TST-027] testimonials is not in the navbar; every other section type is", () => {
    expect(SECTION_META.testimonials.inNav).toBe(false);
    expect(isInNav(SECTION_META.testimonials)).toBe(false);
    for (const type of sectionTypes.filter((t) => t !== "testimonials" && t !== "contact")) {
      expect(SECTION_META[type].inNav).toBeUndefined();
      expect(isInNav(SECTION_META[type])).toBe(true);
    }
  });

  it("[TST-027] the navbar list builder skips inNav: false sections and keeps the page order", () => {
    const rendered = [
      { type: "experience", id: "experience", label: "Experience" },
      { type: "projects", id: "projects", label: "Projects" },
      { type: "testimonials", id: "testimonials", label: "Testimonials" },
      { type: "stack", id: "stack", label: "Stack" },
    ] as const;
    expect(navbarSectionsOf(rendered)).toEqual([
      { id: "experience", label: "Experience" },
      { id: "projects", label: "Projects" },
      { id: "stack", label: "Stack" },
    ]);
  });
});

describe("the contact section type", () => {
  it("[MSG-040] SECTION_META.contact: Let's Talk, nav label Contact, mail-01, /admin/settings#contact, not in the navbar", () => {
    expect(SECTION_META.contact).toEqual({
      type: "contact",
      label: "Let's Talk",
      shortLabel: "Let's Talk",
      navLabel: "Contact",
      icon: "mail-01",
      editHref: "/admin/settings#contact",
      inNav: false,
    });
  });

  it("[MSG-040] isInNav is false for contact and true for the existing section types", () => {
    expect(isInNav(SECTION_META.contact)).toBe(false);
    for (const type of [
      "experience",
      "github",
      "projects",
      "stack",
      "education",
      "blog",
    ] as const) {
      expect(isInNav(SECTION_META[type])).toBe(true);
    }
    expect(sectionTypes.filter((type) => !isInNav(SECTION_META[type]))).toContain("contact");
  });

  it("[MSG-040] the navbar list builder leaves contact out and keeps the page order", () => {
    const rendered = [
      { type: "experience", id: "experience", label: "Experience" },
      { type: "stack", id: "stack", label: "Stack" },
      { type: "contact", id: "contact", label: "Contact" },
    ] as const;
    expect(navbarSectionsOf(rendered)).toEqual([
      { id: "experience", label: "Experience" },
      { id: "stack", label: "Stack" },
    ]);
  });
});
