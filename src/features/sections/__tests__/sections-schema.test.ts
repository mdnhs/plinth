import { describe, expect, it } from "vitest";
import { HOMEPAGE_LAYOUT_DEFAULTS } from "@/server/db/seed";
import { SECTION_META } from "../lib/section-meta";
import { homepageLayoutUpdateSchema, sectionTypes } from "../schemas/sections";

const base = sectionTypes.map((type) => ({ type, visible: true }));

describe("sections layout schema", () => {
  it("[SEC-001] [SEC-035] accepts a complete unique permutation of all seven section types", () => {
    const parsed = homepageLayoutUpdateSchema.parse({
      sections: [
        { type: "blog", visible: false, title: "Writing" },
        { type: "experience", visible: true },
        { type: "projects", visible: true, intro: "Selected builds." },
        { type: "github", visible: true },
        { type: "stack", visible: false },
        { type: "education", visible: true },
        { type: "testimonials", visible: true },
      ],
      version: 2,
    });
    expect(parsed.sections).toHaveLength(7);
    expect(parsed.version).toBe(2);
  });

  it("[SEC-001] [SEC-037] rejects duplicates, missing types, unknown types (hero), and extra fields", () => {
    expect(homepageLayoutUpdateSchema.safeParse({ sections: base.slice(0, base.length - 1), version: 1 }).success).toBe(
      false,
    );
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
  it("[TST-025] the layout schema accepts the seven-type permutation and refuses six or an unknown type", () => {
    expect([...sectionTypes]).toEqual([
      "experience",
      "github",
      "projects",
      "stack",
      "education",
      "blog",
      "testimonials",
    ]);
    const seven = [...base].reverse();
    expect(homepageLayoutUpdateSchema.safeParse({ sections: seven, version: 0 }).success).toBe(true);
    const six = base.filter((item) => item.type !== "testimonials");
    expect(six).toHaveLength(6);
    expect(homepageLayoutUpdateSchema.safeParse({ sections: six, version: 0 }).success).toBe(false);
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [...six, { type: "lets-talk", visible: true }],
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

  it("[TST-026] the default layout puts testimonials right after projects, visible", () => {
    expect(HOMEPAGE_LAYOUT_DEFAULTS.map((item) => item.type)).toEqual([
      "experience",
      "github",
      "projects",
      "testimonials",
      "stack",
      "education",
      "blog",
    ]);
    expect(HOMEPAGE_LAYOUT_DEFAULTS.every((item) => item.visible)).toBe(true);
  });
});
