import { describe, expect, it } from "vitest";
import { HOMEPAGE_LAYOUT_DEFAULTS } from "@/server/db/seed";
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

  it("[SEC-001] [SEC-037] rejects duplicates, missing types, unknown types (hero/testimonials), and extra fields", () => {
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
    expect(homepageLayoutUpdateSchema.safeParse({ sections: base, version: -1 }).success).toBe(false);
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
});

describe("the contact section type", () => {
  it("[MSG-040] the layout schema accepts the permutation with contact and refuses one without it", () => {
    expect(sectionTypes).toContain("contact");
    expect(sectionTypes.indexOf("contact")).toBeGreaterThan(sectionTypes.indexOf("blog"));
    const all = [...base].reverse();
    expect(homepageLayoutUpdateSchema.safeParse({ sections: all, version: 0 }).success).toBe(true);
    const withoutContact = base.filter((item) => item.type !== "contact");
    expect(withoutContact).toHaveLength(sectionTypes.length - 1);
    expect(homepageLayoutUpdateSchema.safeParse({ sections: withoutContact, version: 0 }).success).toBe(
      false,
    );
  });

  it("[MSG-041] the default layout ends with contact, visible", () => {
    expect(HOMEPAGE_LAYOUT_DEFAULTS.at(-1)).toEqual({ type: "contact", visible: true });
    expect(HOMEPAGE_LAYOUT_DEFAULTS.map((item) => item.type).sort()).toEqual([...sectionTypes].sort());
  });
});
