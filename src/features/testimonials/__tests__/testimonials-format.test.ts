import { describe, expect, it } from "vitest";
import { avatarTint, countLabel, initialsFor, normaliseQuote, roleLine } from "../lib/format";

const named = (authorName: string, initials = "") => ({ authorName, initials });

describe("testimonial display formatting", () => {
  it("[TST-009] initials: the first grapheme of the first and last word, one for a one-word name, Latin upper-cased", () => {
    expect(initialsFor(named("Hana Sato"))).toBe("HS");
    expect(initialsFor(named("priya desai"))).toBe("PD");
    expect(initialsFor(named("Pablo  de la Ortiz"))).toBe("PO");
    expect(initialsFor(named("Mary Ann Smith"))).toBe("MS");
    expect(initialsFor(named("  Cher  "))).toBe("C");
    expect(initialsFor(named("élodie ñúñez"))).toBe("ÉÑ");
  });

  it("[TST-009] initials keep a Bengali or CJK grapheme whole and as typed", () => {
    // কি is a consonant plus a vowel sign: one grapheme, two code points.
    expect(initialsFor(named("কিরণ হাসান"))).toBe("কিহা");
    expect(initialsFor(named("王 小明"))).toBe("王小");
    expect(initialsFor(named("محمد علي"))).toBe("مع");
  });

  it("[TST-009] the trimmed initials override wins over the derived letters", () => {
    expect(initialsFor(named("Teammate name", " HS "))).toBe("HS");
    expect(initialsFor(named("Client name", "PO"))).toBe("PO");
    expect(initialsFor(named("Hana Sato", "   "))).toBe("HS");
  });

  it("[TST-009] the role line joins role and company with a middle dot, or the one that is set", () => {
    expect(roleLine({ authorRole: "Engineering Lead", company: "Halcyon" })).toBe(
      "Engineering Lead · Halcyon",
    );
    expect(roleLine({ authorRole: "Product Owner", company: "" })).toBe("Product Owner");
    expect(roleLine({ authorRole: " ", company: "Kestrel Labs" })).toBe("Kestrel Labs");
    expect(roleLine({ authorRole: "", company: "" })).toBe("");
  });

  it("[TST-009] the avatar tint cycles brand, warning, muted by display index", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(avatarTint)).toEqual([
      "brand",
      "warning",
      "muted",
      "brand",
      "warning",
      "muted",
      "brand",
    ]);
  });

  it("[TST-009] count labels read 1 quote and N quotes", () => {
    expect([0, 1, 2, 3, 12].map(countLabel)).toEqual([
      "0 quotes",
      "1 quote",
      "2 quotes",
      "3 quotes",
      "12 quotes",
    ]);
  });

  it("[TST-009] normaliseQuote trims and turns every whitespace run into one space", () => {
    expect(normaliseQuote("  One\n\ntwo\r\n three\t\tfour  ")).toBe("One two three four");
    expect(normaliseQuote("a  b")).toBe("a b");
    expect(normaliseQuote("   ")).toBe("");
  });
});
