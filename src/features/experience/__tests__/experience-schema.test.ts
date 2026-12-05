import { describe, expect, it } from "vitest";
import {
  emptyExperienceEditable,
  employmentTypes,
  experienceCreateSchema,
  experienceEditableSchema,
  experienceMediaProcessInputSchema,
  experienceOrderInputSchema,
  experiencePublishableSchema,
  type ExperienceEditable,
} from "../schemas/experience";
import { slugFromCompany } from "../server/slug";

const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const key = (n: number, suffix = "", ext = "webp") => `uploads/2026/${uuid(n)}${suffix}.${ext}`;

function valid(overrides: Partial<ExperienceEditable> = {}): ExperienceEditable {
  return {
    ...emptyExperienceEditable(),
    slug: "acme",
    role: "Software Engineer",
    company: "Acme",
    location: "Lisbon",
    startMonth: "2024-03",
    endMonth: "2025-06",
    summary: "Built the booking flow.",
    ...overrides,
  };
}

function paths(result: { success: boolean; error?: { issues: { path: PropertyKey[] }[] } }): string[] {
  return (result.error?.issues ?? []).map((issue) => issue.path.map(String).join("."));
}

describe("experience schemas", () => {
  it("[EXP-006] an end month before the start month is refused at endMonth", () => {
    const result = experienceEditableSchema.safeParse(valid({ startMonth: "2025-01", endMonth: "2024-12" }));
    expect(result.success).toBe(false);
    expect(paths(result)).toContain("endMonth");
    expect(experienceEditableSchema.safeParse(valid({ startMonth: "2025-01", endMonth: "2025-01" })).success).toBe(
      true,
    );
    expect(experienceEditableSchema.safeParse(valid({ startMonth: "2025-13" })).success).toBe(false);
  });

  it("[EXP-006] isCurrent forces endMonth to null", () => {
    const result = experienceEditableSchema.parse(valid({ isCurrent: true, endMonth: "2020-01" }));
    expect(result.endMonth).toBeNull();
  });

  it("[EXP-006] skills are trimmed, 1..40 chars, at most 10 and unique ignoring case", () => {
    expect(experienceEditableSchema.parse(valid({ skills: ["  React ", "TypeScript"] })).skills).toEqual([
      "React",
      "TypeScript",
    ]);
    expect(paths(experienceEditableSchema.safeParse(valid({ skills: ["React", "react"] })))).toContain("skills.1");
    expect(paths(experienceEditableSchema.safeParse(valid({ skills: ["  "] })))).toContain("skills.0");
    expect(paths(experienceEditableSchema.safeParse(valid({ skills: ["x".repeat(41)] })))).toContain("skills.0");
    const eleven = Array.from({ length: 11 }, (_, i) => `skill-${i}`);
    expect(paths(experienceEditableSchema.safeParse(valid({ skills: eleven })))).toContain("skills");
  });

  it("[EXP-006] the gallery holds at most 20 photos with captions up to 120 characters", () => {
    const photo = (n: number, caption = "") => ({
      id: `photo-${n}`,
      key: key(n, "-w1600"),
      variants: [{ key: key(n, "-w480"), width: 480, height: 320 }],
      width: 1600,
      height: 1067,
      caption,
    });
    const twenty = Array.from({ length: 20 }, (_, i) => photo(i + 1));
    expect(experienceEditableSchema.safeParse(valid({ gallery: twenty })).success).toBe(true);
    expect(paths(experienceEditableSchema.safeParse(valid({ gallery: [...twenty, photo(21)] })))).toContain(
      "gallery",
    );
    expect(
      paths(experienceEditableSchema.safeParse(valid({ gallery: [photo(1, "c".repeat(121))] }))),
    ).toContain("gallery.0.caption");
    // Gallery keys are server-generated keys only, never a raw SVG.
    expect(
      experienceEditableSchema.safeParse(valid({ gallery: [{ ...photo(1), key: key(1, "", "svg") }] })).success,
    ).toBe(false);
  });

  it("[EXP-011] stored logo, gallery and share image keys must be processed WebP variants, never originals", () => {
    const original = key(9, "", "png");
    const variant = { key: key(9, "-w480"), width: 480, height: 320 };
    const photo = { id: "p1", key: key(9, "-w1600"), variants: [variant], width: 1600, height: 1067, caption: "" };
    expect(
      experienceEditableSchema.safeParse(
        valid({ logoKey: key(8, "-w256"), ogImageKey: key(7, "-og"), gallery: [photo] }),
      ).success,
    ).toBe(true);
    expect(paths(experienceEditableSchema.safeParse(valid({ logoKey: original })))).toContain("logoKey");
    expect(paths(experienceEditableSchema.safeParse(valid({ ogImageKey: original })))).toContain("ogImageKey");
    expect(
      paths(experienceEditableSchema.safeParse(valid({ gallery: [{ ...photo, key: original }] }))),
    ).toContain("gallery.0.key");
    expect(
      paths(experienceEditableSchema.safeParse(valid({ logoVariants: [{ ...variant, key: original }] }))),
    ).toContain("logoVariants.0.key");
  });

  it("[EXP-006] images in details must be processed WebP variants, never originals", () => {
    const image = (src: string) => ({
      type: "doc",
      content: [{ type: "image", attrs: { src, alt: "Team", width: 10, height: 10, decorative: false } }],
    });
    expect(experienceEditableSchema.safeParse({ ...valid(), details: image(key(5, "-w960")) }).success).toBe(true);
    expect(paths(experienceEditableSchema.safeParse({ ...valid(), details: image(key(5, "", "jpg")) }))).toContain(
      "details",
    );
  });

  it("[EXP-006] location, meta title and meta description have their length limits", () => {
    expect(paths(experienceEditableSchema.safeParse(valid({ location: "l".repeat(81) })))).toContain("location");
    expect(paths(experienceEditableSchema.safeParse(valid({ metaTitle: "t".repeat(61) })))).toContain("metaTitle");
    expect(
      paths(experienceEditableSchema.safeParse(valid({ metaDescription: "d".repeat(161) }))),
    ).toContain("metaDescription");
    expect(
      experienceEditableSchema.safeParse(
        valid({ location: "l".repeat(80), metaTitle: "t".repeat(60), metaDescription: "d".repeat(160) }),
      ).success,
    ).toBe(true);
  });

  it("[EXP-006] employment type is one of the fixed list", () => {
    expect(employmentTypes).toEqual(["full-time", "part-time", "contract", "freelance", "internship"]);
    for (const type of employmentTypes) {
      expect(experienceEditableSchema.safeParse(valid({ employmentType: type })).success).toBe(true);
    }
    const bad = { ...valid(), employmentType: "volunteer" };
    expect(paths(experienceEditableSchema.safeParse(bad))).toContain("employmentType");
  });

  it("[EXP-006] details must be a valid rich text document", () => {
    const details = { type: "doc", content: [{ type: "table" }] };
    expect(paths(experienceEditableSchema.safeParse({ ...valid(), details }))).toContain("details");
    const ok = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] };
    expect(experienceEditableSchema.parse({ ...valid(), details: ok }).details).toEqual(ok);
  });

  it("[EXP-004] publishing requires role, company, start month, end month or current, and a summary", () => {
    const empty = { ...emptyExperienceEditable(), slug: "draft" };
    // A draft may be incomplete.
    expect(experienceEditableSchema.safeParse(empty).success).toBe(true);
    const result = experiencePublishableSchema.safeParse(empty);
    expect(result.success).toBe(false);
    expect(paths(result).sort()).toEqual(["company", "endMonth", "role", "startMonth", "summary"]);
    expect(experiencePublishableSchema.safeParse(valid({ endMonth: null, isCurrent: true })).success).toBe(true);
    expect(paths(experiencePublishableSchema.safeParse(valid({ summary: "s".repeat(181) })))).toContain("summary");
    expect(paths(experiencePublishableSchema.safeParse(valid({ role: "r".repeat(81) })))).toContain("role");
  });

  it("[EXP-007] slugs are lowercase hyphenated ASCII, 1..80 characters", () => {
    for (const slug of ["acme", "acme-2", "big-co-inc"]) {
      expect(experienceEditableSchema.safeParse(valid({ slug })).success, slug).toBe(true);
    }
    for (const slug of ["", "Acme", "acme--co", "-acme", "acme-", "ácme", "a".repeat(81), "a/b"]) {
      expect(paths(experienceEditableSchema.safeParse(valid({ slug }))), slug).toContain("slug");
    }
    // A new role may omit the slug; the server generates one from the company.
    const withoutSlug: Record<string, unknown> = { ...valid() };
    delete withoutSlug.slug;
    expect(experienceCreateSchema.safeParse(withoutSlug).success).toBe(true);
  });

  it("[EXP-007] slugFromCompany lowercases, strips accents, hyphenates and suffixes collisions", () => {
    expect(slugFromCompany("Acme, Inc.", new Set())).toBe("acme-inc");
    expect(slugFromCompany("Café  Nova — Studio", new Set())).toBe("cafe-nova-studio");
    expect(slugFromCompany("Acme", new Set(["acme"]))).toBe("acme-2");
    expect(slugFromCompany("Acme", new Set(["acme", "acme-2"]))).toBe("acme-3");
    expect(slugFromCompany("", new Set())).toBe("role");
    expect(slugFromCompany("東京", new Set(["role"]))).toBe("role-2");
    const long = slugFromCompany("x".repeat(200), new Set(["x".repeat(80)]));
    expect(long.length).toBeLessThanOrEqual(80);
    expect(long.endsWith("-2")).toBe(true);
  });

  it("[EXP-008] the order body takes unique role ids and the order version", () => {
    expect(experienceOrderInputSchema.safeParse({ ids: [uuid(1), uuid(2)], version: 3 }).success).toBe(true);
    expect(experienceOrderInputSchema.safeParse({ ids: [uuid(1), uuid(1)], version: 3 }).success).toBe(false);
    expect(experienceOrderInputSchema.safeParse({ ids: ["x"], version: 3 }).success).toBe(false);
    expect(experienceOrderInputSchema.safeParse({ ids: [uuid(1)] }).success).toBe(false);
  });

  it("[EXP-010] the process body accepts an SVG key only for the logo kind", () => {
    const svg = key(1, "", "svg");
    expect(experienceMediaProcessInputSchema.safeParse({ kind: "logo", key: svg }).success).toBe(true);
    expect(experienceMediaProcessInputSchema.safeParse({ kind: "photo", key: svg }).success).toBe(false);
    expect(experienceMediaProcessInputSchema.safeParse({ kind: "og", key: svg }).success).toBe(false);
    for (const kind of ["photo", "logo", "og"]) {
      expect(experienceMediaProcessInputSchema.safeParse({ kind, key: key(2, "", "png") }).success).toBe(true);
      // A PDF or a generated variant is never processed as an image.
      expect(experienceMediaProcessInputSchema.safeParse({ kind, key: key(3, "", "pdf") }).success).toBe(false);
      expect(experienceMediaProcessInputSchema.safeParse({ kind, key: key(4, "-w480") }).success).toBe(false);
    }
  });
});
