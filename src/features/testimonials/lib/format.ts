import type { AvatarTint } from "@/shared/ui/avatar";

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

/** The user-perceived characters of `text` (a Bengali consonant plus vowel sign is one). */
export function graphemes(text: string): string[] {
  return [...segmenter.segment(text)].map((part) => part.segment);
}

/** Every whitespace run (line breaks, tabs, no-break and line separators included) as one space, trimmed (TST-006). */
export function normaliseQuote(text: string): string {
  return text.replace(/\s+/gu, " ").trim();
}

const LATIN = /\p{Script=Latin}/u;

/** The first grapheme of a word: a Latin letter upper-cased, any other script kept whole and as typed. */
function initial(word: string): string {
  const first = graphemes(word)[0] ?? "";
  return LATIN.test(first) ? first.toUpperCase() : first;
}

/**
 * The initials shown when a testimonial has no photo (TST-009, OD-227): the trimmed `initials` override when set,
 * else the first grapheme of the first and of the last word of the name (one for a one-word name).
 */
export function initialsFor(t: { authorName: string; initials: string }): string {
  const stored = t.initials.trim();
  if (stored) return stored;
  const words = t.authorName.trim().split(/\s+/u).filter(Boolean);
  if (words.length === 0) return "";
  if (words.length === 1) return initial(words[0]!);
  return initial(words[0]!) + initial(words[words.length - 1]!);
}

/** "Role · Company" as drawn (U+00B7 with a space each side), only the part that is set, or "" (TST-009). */
export function roleLine(t: { authorRole: string; company: string }): string {
  return [t.authorRole.trim(), t.company.trim()].filter(Boolean).join(" · ");
}

/** The three Testimonials fills (TST-009); `blue` is the Messages inbox fill only. */
export type TestimonialTint = Exclude<AvatarTint, "blue">;

const TINTS: readonly TestimonialTint[] = ["brand", "warning", "muted"];

/** The initials fill by display index, as drawn left to right: brand, warning, muted, then again (TST-009). */
export function avatarTint(index: number): TestimonialTint {
  return TINTS[((index % TINTS.length) + TINTS.length) % TINTS.length]!;
}

/** "1 quote" / "N quotes" (TST-009). */
export function countLabel(n: number): string {
  return `${n} quote${n === 1 ? "" : "s"}`;
}
