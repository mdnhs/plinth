import { describe, expect, it } from "vitest";
import { HOMEPAGE_LAYOUT_DEFAULTS } from "@/server/db/seed";
import { SECTION_META } from "../lib/section-meta";
import { homepageLayoutUpdateSchema, sectionTypes } from "../schemas/sections";

const base = sectionTypes.map((type) => ({ type, visible: true }));

describe("sections layout schema", () => {
  it("[SEC-001] [SEC-035] accepts a complete unique permutation of all section types", () => {
    const sections = [...sectionTypes].reverse().map((type, index) => ({
      type,
      visible: index % 2 === 0,
      ...(type === "blog" ? { title: "Writing" } : {}),
      ...(type === "projects" ? { intro: "Selected builds." } : {}),
    }));
    const parsed = homepageLayoutUpdateSchema.parse({ sections, version: 2 });
    expect(parsed.sections).toHaveLength(sectionTypes.length);
    expect(parsed.version).toBe(2);
  });

  it("[SEC-001] [SEC-037] rejects duplicates, missing types, unknown types (hero, lets-talk), and extra fields", () => {
    expect(
      homepageLayoutUpdateSchema.safeParse({ sections: base.slice(0, base.length - 1), version: 1 })
        .success,
    ).toBe(false);
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [...base.slice(0, base.length - 1), { type: "experience", visible: false }],
        version: 1,
      }).success,
    ).toBe(false);
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [...base.slice(0, base.length - 1), { type: "hero", visible: true }],
        version: 1,
      }).success,
    ).toBe(false);
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [{ ...base[0]!, extra: 1 }, ...base.slice(1)],
        version: 1,
      }).success,
    ).toBe(false);
  });

  it("[SEC-036] validates version bounds and title/intro limits", () => {
    expect(homepageLayoutUpdateSchema.safeParse({ sections: base, version: -1 }).success).toBe(
      false,
    );
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [{ type: "experience", visible: true, title: "x".repeat(81) }, ...base.slice(1)],
        version: 1,
      }).success,
    ).toBe(false);
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [{ type: "experience", visible: true, intro: "x".repeat(201) }, ...base.slice(1)],
        version: 1,
      }).success,
    ).toBe(false);
  });

  it("[BLG-064] the blog entry may store a listIntro (the /blog lead, OD-206); other sections may not", () => {
    const withListIntro = (type: string) =>
      homepageLayoutUpdateSchema.safeParse({
        sections: base.map((item) =>
          item.type === type ? { ...item, listIntro: "Notes on frontend architecture." } : item,
        ),
        version: 1,
      });
    const parsed = withListIntro("blog");
    expect(parsed.success).toBe(true);
    expect(parsed.data?.sections.find((item) => item.type === "blog")?.listIntro).toBe(
      "Notes on frontend architecture.",
    );
    expect(withListIntro("projects").success).toBe(false);
  });
});

describe("the testimonials section type", () => {
  it("[TST-025] the layout schema accepts the full permutation and refuses one without testimonials or an unknown type", () => {
    expect([...sectionTypes]).toEqual([
      "experience",
      "github",
      "projects",
      "stack",
      "education",
      "blog",
      "testimonials",
      "contact",
    ]);
    const all = [...base].reverse();
    expect(homepageLayoutUpdateSchema.safeParse({ sections: all, version: 0 }).success).toBe(true);
    const without = base.filter((item) => item.type !== "testimonials");
    expect(without).toHaveLength(sectionTypes.length - 1);
    expect(homepageLayoutUpdateSchema.safeParse({ sections: without, version: 0 }).success).toBe(
      false,
    );
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [...without, { type: "lets-talk", visible: true }],
        version: 0,
      }).success,
    ).toBe(false);
  });

  it("[TST-025] SECTION_META.testimonials: Testimonials, user icon, /admin/testimonials, not in the navbar", () => {
    expect(SECTION_META.testimonials).toEqual({
      type: "testimonials",
      label: "Testimonials",
      shortLabel: "Testimonials",
      icon: "user",
      editHref: "/admin/testimonials",
      inNav: false,
    });
  });

  it("[SEC-003] the default layout follows the 1920 home rows of Figma 2062:5743, all visible (OD-277)", () => {
    expect(HOMEPAGE_LAYOUT_DEFAULTS.map((item) => item.type)).toEqual([
      "experience",
      "projects",
      "testimonials",
      "github",
      "stack",
      "education",
      "blog",
      "contact",
    ]);
    expect(HOMEPAGE_LAYOUT_DEFAULTS.every((item) => item.visible)).toBe(true);
  });

  it("[TST-026] the default layout puts testimonials right after projects, visible", () => {
    const types = HOMEPAGE_LAYOUT_DEFAULTS.map((item) => item.type);
    expect(types.indexOf("testimonials")).toBe(types.indexOf("projects") + 1);
    expect(HOMEPAGE_LAYOUT_DEFAULTS.find((item) => item.type === "testimonials")).toEqual({
      type: "testimonials",
      visible: true,
    });
  });
});

describe("the contact section type", () => {
  it("[MSG-040] the layout schema accepts the permutation with contact and refuses one without it", () => {
    expect(sectionTypes).toContain("contact");
    expect(sectionTypes.indexOf("contact")).toBeGreaterThan(sectionTypes.indexOf("blog"));
    const all = [...base].reverse();
    expect(homepageLayoutUpdateSchema.safeParse({ sections: all, version: 0 }).success).toBe(true);
    const withoutContact = base.filter((item) => item.type !== "contact");
    expect(withoutContact).toHaveLength(sectionTypes.length - 1);
    expect(
      homepageLayoutUpdateSchema.safeParse({ sections: withoutContact, version: 0 }).success,
    ).toBe(false);
  });

  it("[MSG-041] the default layout ends with contact, visible", () => {
    expect(HOMEPAGE_LAYOUT_DEFAULTS.at(-1)).toEqual({ type: "contact", visible: true });
    expect(HOMEPAGE_LAYOUT_DEFAULTS.map((item) => item.type).sort()).toEqual(
      [...sectionTypes].sort(),
    );
  });
});
