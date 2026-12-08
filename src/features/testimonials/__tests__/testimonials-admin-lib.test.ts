import { describe, expect, it } from "vitest";
import {
  TESTIMONIAL_FORM_FIELDS,
  TESTIMONIAL_PHOTO_RULE,
  countDirtyFields,
  emptyTestimonialForm,
  formFromTestimonial,
  quoteCount,
  quoteCounterAnnouncement,
  testimonialLabel,
  validateTestimonialForm,
} from "../lib/admin";
import type { AdminTestimonial } from "../schemas/testimonials";

const stored: AdminTestimonial = {
  id: "00000000-0000-4000-8000-000000000001",
  quote: "Reviews got faster and bugs got rarer.",
  authorName: "Hana Sato",
  authorRole: "Engineering Lead",
  company: "Halcyon",
  initials: "",
  avatarKey: null,
  avatar: null,
  visible: true,
  position: 0,
  version: 3,
  updatedAt: "2026-12-01T12:00:00.000Z",
};

describe("testimonials admin form helpers", () => {
  it("[TST-034] a new testimonial starts empty with Show on site on", () => {
    expect(emptyTestimonialForm()).toEqual({
      quote: "",
      authorName: "",
      authorRole: "",
      company: "",
      initials: "",
      avatarKey: null,
      visible: true,
    });
  });

  it("[TST-034] the form of a stored testimonial holds its editable fields only, in the sheet's order", () => {
    const form = formFromTestimonial(stored);
    expect(Object.keys(form).sort()).toEqual([...TESTIMONIAL_FORM_FIELDS].sort());
    expect(TESTIMONIAL_FORM_FIELDS).toEqual([
      "quote",
      "authorName",
      "authorRole",
      "company",
      "avatarKey",
      "initials",
      "visible",
    ]);
    expect(form.quote).toBe(stored.quote);
  });

  it("[TST-038] the dirty field count is the number of fields that differ from the saved values", () => {
    const base = formFromTestimonial(stored);
    expect(countDirtyFields(base, base)).toBe(0);
    expect(countDirtyFields({ ...base, quote: "New", company: "", visible: false }, base)).toBe(3);
    expect(countDirtyFields({ ...base, avatarKey: "uploads/x-w256.webp" }, base)).toBe(1);
  });

  it("[TST-036] validation uses the shared schema: one message per field in the sheet's order", () => {
    const result = validateTestimonialForm({
      ...emptyTestimonialForm(),
      quote: "   ",
      initials: "ABCD",
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(Object.keys(result.errors)).toEqual(["quote", "authorName", "initials"]);
    expect(result.errors.quote).toBe("Enter the quote");
    expect(result.errors.authorName).toBe("Enter the name");
  });

  it("[TST-036] a valid form gives the normalised input the server stores", () => {
    const result = validateTestimonialForm({
      ...formFromTestimonial(stored),
      quote: "  Reviews got\nfaster.  ",
    });
    expect(result).toEqual({
      ok: true,
      input: { ...formFromTestimonial(stored), quote: "Reviews got faster." },
    });
  });

  it("[TST-034] the quote counter counts code points of the normalised quote", () => {
    expect(quoteCount("")).toBe(0);
    expect(quoteCount("  a \n b  ")).toBe(3);
    expect(quoteCount("দারুণ কাজ 👍")).toBe([..."দারুণ কাজ 👍"].length);
    expect(
      validateTestimonialForm({ ...formFromTestimonial(stored), quote: "a".repeat(401) }),
    ).toMatchObject({ ok: false, errors: { quote: "Keep the quote under 400 characters" } });
    expect(
      validateTestimonialForm({ ...formFromTestimonial(stored), quote: "a".repeat(400) }).ok,
    ).toBe(true);
  });

  it("[TST-085] the counter announcement is empty below 360, one steady text from 360 and another at the limit", () => {
    expect(quoteCounterAnnouncement(359)).toBe("");
    expect(quoteCounterAnnouncement(360)).toBe(quoteCounterAnnouncement(399));
    expect(quoteCounterAnnouncement(360)).toBe("Quote: nearly at the 400 character limit.");
    expect(quoteCounterAnnouncement(400)).toBe("Quote: 400 of 400 characters, the limit.");
    expect(quoteCounterAnnouncement(420)).toBe("Quote: 400 of 400 characters, the limit.");
  });

  it("[TST-030] a row is named after the person, with a fallback for a blank name", () => {
    expect(testimonialLabel({ authorName: " Hana Sato " })).toBe("Hana Sato");
    expect(testimonialLabel({ authorName: "  " })).toBe("Untitled testimonial");
  });

  it("[TST-010] the photo upload rule takes JPG, PNG or WebP up to 5 MB and never an SVG", () => {
    expect(TESTIMONIAL_PHOTO_RULE.maxBytes).toBe(5 * 1024 * 1024);
    expect(TESTIMONIAL_PHOTO_RULE.svg).toBe(false);
    expect(TESTIMONIAL_PHOTO_RULE.typeMessage).toBe("Use a JPG, PNG or WebP photo");
  });
});
