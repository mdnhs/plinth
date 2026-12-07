import { describe, expect, it } from "vitest";
import { homepageLayoutUpdateSchema, sectionTypes } from "../schemas/sections";

const base = sectionTypes.map((type) => ({ type, visible: true }));

describe("sections layout schema", () => {
  it("[SEC-001] [SEC-035] accepts a complete unique permutation of all six section types", () => {
    const parsed = homepageLayoutUpdateSchema.parse({
      sections: [
        { type: "blog", visible: false, title: "Writing" },
        { type: "experience", visible: true },
        { type: "projects", visible: true, intro: "Selected builds." },
        { type: "github", visible: true },
        { type: "stack", visible: false },
        { type: "education", visible: true },
      ],
      version: 2,
    });
    expect(parsed.sections).toHaveLength(6);
    expect(parsed.version).toBe(2);
  });

  it("[SEC-001] [SEC-037] rejects duplicates, missing types, unknown types (hero/testimonials), and extra fields", () => {
    expect(
      homepageLayoutUpdateSchema.safeParse({ sections: base.slice(0, 5), version: 1 }).success,
    ).toBe(false);
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [...base.slice(0, 5), { type: "experience", visible: false }],
        version: 1,
      }).success,
    ).toBe(false);
    expect(
      homepageLayoutUpdateSchema.safeParse({
        sections: [...base.slice(0, 5), { type: "hero", visible: true }],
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
