import { describe, expect, it } from "vitest";
import { experienceSlugSchema } from "../schemas/experience";
import { slugFromCompany } from "../server/slug";

describe("reserved experience slugs", () => {
  it("[EXP-007] a slug cannot take the list page's Open Graph image route name", () => {
    expect(experienceSlugSchema.safeParse("opengraph-image").success).toBe(false);
    expect(experienceSlugSchema.safeParse("opengraph-image-2").success).toBe(false);
    expect(experienceSlugSchema.safeParse("opengraph-imagery").success).toBe(true);
    expect(slugFromCompany("OpenGraph Image", new Set())).toBe("role-opengraph-image");
  });
});
