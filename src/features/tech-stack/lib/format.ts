import { visibleTechStack } from "./visibility";

const segmenter = new Intl.Segmenter("en", { granularity: "grapheme" });

/** The user-perceived characters of `text` (a Bengali consonant plus vowel sign is one). */
function graphemes(text: string): string[] {
  return [...segmenter.segment(text)].map((part) => part.segment);
}

const LATIN = /\p{Script=Latin}/u;

/** Upper-cases a Latin grapheme only; any other script is kept as typed (TEC-011). */
function initial(word: string): string {
  const first = graphemes(word)[0] ?? "";
  return LATIN.test(first) ? first.toUpperCase() : first;
}

/**
 * The monogram shown when a technology has no logo (TEC-011, OD-177): the trimmed stored `monogram` when set, else
 * the first grapheme of the first word plus the first grapheme of the second word (one for a one-word name).
 */
export function monogramFor(tech: { name: string; monogram: string }): string {
  const stored = tech.monogram.trim();
  if (stored) return stored;
  const words = tech.name.trim().split(/\s+/u).filter(Boolean);
  return words.slice(0, 2).map(initial).join("");
}

/** Mono/Micro 9px for up to two graphemes, Mono/Nano 7px for three (TEC-011, TEC-062). */
export function monogramSize(text: string): "micro" | "nano" {
  return graphemes(text).length <= 2 ? "micro" : "nano";
}

type LogoItem = { visible: boolean; position: number; logoKey: string | null };

/** The visible technologies without a logo, in display order (TEC-011, TEC-030, OD-181). */
export function missingLogos<G extends { position: number; technologies: readonly LogoItem[] }>(
  groups: readonly G[],
): G["technologies"][number][] {
  return visibleTechStack(groups)
    .flatMap((group) => group.technologies)
    .filter((tech) => !tech.logoKey);
}

/** "A, B and C" without the serial comma, as drawn in the banner (`97:2785`). */
const list = new Intl.ListFormat("en-GB", { style: "long", type: "conjunction" });

/**
 * The names in the Missing logos banner (TEC-011, OD-181): "Next.js, Node.js and PostgreSQL"; more than three read
 * "Next.js, Node.js, PostgreSQL and 2 more".
 */
export function missingLogosLine(names: readonly string[]): string {
  if (names.length <= 3) return list.format(names);
  return `${names.slice(0, 3).join(", ")} and ${names.length - 3} more`;
}

/** "1 item" / "N items" (group header) and "1 tool" / "N tools" (summary) (TEC-011, OD-181). */
export function countLabel(n: number, unit: "item" | "tool"): string {
  return `${n} ${unit}${n === 1 ? "" : "s"}`;
}
