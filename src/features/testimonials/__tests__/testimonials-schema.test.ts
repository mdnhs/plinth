import { describe, expect, it } from "vitest";
import {
  TESTIMONIAL_LIMITS,
  testimonialAvatarVariants,
  testimonialInputSchema,
  testimonialMediaProcessInputSchema,
  testimonialOrderInputSchema,
  testimonialSaveInputSchema,
  type TestimonialInput,
} from "../schemas/testimonials";

const AVATAR = "uploads/2026/00000000-0000-4000-8000-00000000a001-w256.webp";
const ORIGINAL = "uploads/2026/00000000-0000-4000-8000-00000000a001.jpg";

function input(overrides: Partial<Record<keyof TestimonialInput, unknown>> = {}) {
  return {
    quote: "Reliable, clear in code review, and quick to pick up new tools.",
    authorName: "Pablo Ortiz",
    authorRole: "Product Owner",
    company: "Basketly",
    initials: "",
    avatarKey: null,
    visible: true,
    ...overrides,
  };
}

/** The field paths of the failures, or null when the value is valid. */
function paths(value: unknown): string[] | null {
  const result = testimonialInputSchema.safeParse(value);
  return result.success ? null : result.error.issues.map((issue) => issue.path.join("."));
}

describe("testimonial input validation", () => {
  it("[TST-006] the limits count code points: quote 400, name, role and company 80, initials 3 graphemes", () => {
    expect(TESTIMONIAL_LIMITS).toEqual({
      quote: 400,
      authorName: 80,
      authorRole: 80,
      company: 80,
      initials: 3,
    });
    // A Bengali name, 80 code points of astral emoji and a 400-code-point quote are all valid.
    expect(paths(input({ authorName: "সৌরভ হাসান" }))).toBeNull();
    expect(paths(input({ authorName: "😀".repeat(80) }))).toBeNull();
    expect(paths(input({ authorName: "😀".repeat(81) }))).toEqual(["authorName"]);
    expect(paths(input({ quote: "ক".repeat(400) }))).toBeNull();
    expect(paths(input({ quote: "ক".repeat(401) }))).toEqual(["quote"]);
    expect(paths(input({ quote: "語".repeat(399) + "😀" }))).toBeNull();
    expect(paths(input({ authorRole: "a".repeat(81), company: "b".repeat(81) }))?.sort()).toEqual([
      "authorRole",
      "company",
    ]);
    expect(paths(input({ authorRole: "", company: "" }))).toBeNull();
    expect(paths(input({ quote: "   ", authorName: " " }))?.sort()).toEqual([
      "authorName",
      "quote",
    ]);
  });

  it("[TST-006] initials are up to three graphemes after trimming; four are refused; empty means derived", () => {
    expect(testimonialInputSchema.parse(input({ initials: "  HS " })).initials).toBe("HS");
    expect(paths(input({ initials: "" }))).toBeNull();
    expect(paths(input({ initials: "ABC" }))).toBeNull();
    // A Bengali consonant with a vowel sign is one grapheme (two code points): three are allowed.
    expect(paths(input({ initials: "কিকিকি" }))).toBeNull();
    expect(paths(input({ initials: "ABCD" }))).toEqual(["initials"]);
    expect(paths(input({ initials: "কিকিকিকি" }))).toEqual(["initials"]);
  });

  it("[TST-006] the quote is normalised: trimmed and every whitespace run, line breaks included, becomes one space", () => {
    const parsed = testimonialInputSchema.parse(
      input({
        quote: "  Alex turned a messy\n\nbooking flow\t into   something clear.  ",
        authorName: "  Hana Sato ",
        authorRole: " Engineering Lead ",
        company: " Halcyon ",
      }),
    );
    expect(parsed).toMatchObject({
      quote: "Alex turned a messy booking flow into something clear.",
      authorName: "Hana Sato",
      authorRole: "Engineering Lead",
      company: "Halcyon",
    });
    // The limit applies after normalising: 400 code points spread by extra spaces still pass.
    expect(paths(input({ quote: `${"a ".repeat(200).trim()}${"   ".repeat(50)}` }))).toBeNull();
  });

  it("[TST-006] the photo key is a processed -w256 key or null; visible is a boolean; unknown fields are refused", () => {
    expect(paths(input({ avatarKey: AVATAR }))).toBeNull();
    expect(paths(input({ avatarKey: ORIGINAL }))).toEqual(["avatarKey"]);
    expect(paths(input({ avatarKey: AVATAR.replace("-w256", "-w128") }))).toEqual(["avatarKey"]);
    expect(paths(input({ avatarKey: "../secrets-w256.webp" }))).toEqual(["avatarKey"]);
    expect(paths(input({ visible: "yes" }))).toEqual(["visible"]);
    expect(paths({ ...input(), rating: 5 })).toEqual([""]);
    expect(paths({ ...input(), slug: "x" })).toEqual([""]);
  });

  it("[TST-006] save and delete versions are positive int4 values", () => {
    expect(testimonialSaveInputSchema.safeParse({ testimonial: input(), version: 1 }).success).toBe(
      true,
    );
    for (const version of [0, 1.5, 2_147_483_648]) {
      expect(testimonialSaveInputSchema.safeParse({ testimonial: input(), version }).success).toBe(
        false,
      );
    }
  });

  it("[TST-007] the order body takes uuids and an order version from 0; repeats reach the service", () => {
    const id = "00000000-0000-4000-8000-000000000001";
    expect(testimonialOrderInputSchema.safeParse({ ids: [id, id], version: 0 }).success).toBe(true);
    expect(testimonialOrderInputSchema.safeParse({ ids: ["x"], version: 0 }).success).toBe(false);
    expect(testimonialOrderInputSchema.safeParse({ ids: [id], version: -1 }).success).toBe(false);
    expect(
      testimonialOrderInputSchema.safeParse({ ids: [id], version: 2_147_483_648 }).success,
    ).toBe(false);
  });

  it("[TST-010] processing takes a JPG, PNG or WebP original of the presign route as an avatar", () => {
    const ok = (key: string) =>
      testimonialMediaProcessInputSchema.safeParse({ kind: "avatar", key }).success;
    expect(ok(ORIGINAL)).toBe(true);
    expect(ok(ORIGINAL.replace(".jpg", ".png"))).toBe(true);
    expect(ok(ORIGINAL.replace(".jpg", ".webp"))).toBe(true);
    expect(ok(ORIGINAL.replace(".jpg", ".avif"))).toBe(false);
    expect(ok(ORIGINAL.replace(".jpg", ".pdf"))).toBe(false);
    expect(ok(AVATAR)).toBe(false);
    expect(
      testimonialMediaProcessInputSchema.safeParse({ kind: "logo", key: ORIGINAL }).success,
    ).toBe(false);
  });

  it("[TST-011] the stored variants follow from the -w256 key: the -w128 and -w256 squares", () => {
    expect(testimonialAvatarVariants(null)).toEqual([]);
    const base = AVATAR.replace("-w256.webp", "");
    expect(testimonialAvatarVariants(AVATAR)).toEqual([
      { key: `${base}-w128.webp`, width: 128, height: 128 },
      { key: AVATAR, width: 256, height: 256 },
    ]);
  });
});
