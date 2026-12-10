export type ProjectPatternItem = {
  slug: string;
  name: string;
  src: string;
};

export const PROJECT_PATTERNS = [
  { slug: "sunset", name: "Sunset", src: "/design-system/project-patterns/sunset.svg" },
  { slug: "ocean", name: "Ocean", src: "/design-system/project-patterns/ocean.svg" },
  { slug: "forest", name: "Forest", src: "/design-system/project-patterns/forest.svg" },
  { slug: "candy", name: "Candy", src: "/design-system/project-patterns/candy.svg" },
  { slug: "monochrome", name: "Monochrome", src: "/design-system/project-patterns/monochrome.svg" },
  { slug: "lavender", name: "Lavender", src: "/design-system/project-patterns/lavender.svg" },
  { slug: "citrus", name: "Citrus", src: "/design-system/project-patterns/citrus.svg" },
  { slug: "terracotta", name: "Terracotta", src: "/design-system/project-patterns/terracotta.svg" },
  { slug: "mint", name: "Mint", src: "/design-system/project-patterns/mint.svg" },
  { slug: "midnight", name: "Midnight", src: "/design-system/project-patterns/midnight.svg" },
  { slug: "berry", name: "Berry", src: "/design-system/project-patterns/berry.svg" },
  { slug: "desert", name: "Desert", src: "/design-system/project-patterns/desert.svg" },
  { slug: "aurora", name: "Aurora", src: "/design-system/project-patterns/aurora.svg" },
  { slug: "peach", name: "Peach", src: "/design-system/project-patterns/peach.svg" },
  { slug: "nordic", name: "Nordic", src: "/design-system/project-patterns/nordic.svg" },
  { slug: "retro-70s", name: "Retro 70s", src: "/design-system/project-patterns/retro-70s.svg" },
  { slug: "neon", name: "Neon", src: "/design-system/project-patterns/neon.svg" },
  { slug: "coffee", name: "Coffee", src: "/design-system/project-patterns/coffee.svg" },
  { slug: "sakura", name: "Sakura", src: "/design-system/project-patterns/sakura.svg" },
  { slug: "lagoon", name: "Lagoon", src: "/design-system/project-patterns/lagoon.svg" },
  { slug: "tangerine", name: "Tangerine", src: "/design-system/project-patterns/tangerine.svg" },
  { slug: "seafoam", name: "Seafoam", src: "/design-system/project-patterns/seafoam.svg" },
  { slug: "blush", name: "Blush", src: "/design-system/project-patterns/blush.svg" },
  { slug: "cobalt", name: "Cobalt", src: "/design-system/project-patterns/cobalt.svg" },
  { slug: "olive", name: "Olive", src: "/design-system/project-patterns/olive.svg" },
  { slug: "grape", name: "Grape", src: "/design-system/project-patterns/grape.svg" },
  { slug: "coral-reef", name: "Coral Reef", src: "/design-system/project-patterns/coral-reef.svg" },
  {
    slug: "charcoal-gold",
    name: "Charcoal Gold",
    src: "/design-system/project-patterns/charcoal-gold.svg",
  },
  { slug: "lemonade", name: "Lemonade", src: "/design-system/project-patterns/lemonade.svg" },
  { slug: "arctic", name: "Arctic", src: "/design-system/project-patterns/arctic.svg" },
  { slug: "matcha", name: "Matcha", src: "/design-system/project-patterns/matcha.svg" },
  { slug: "bubblegum", name: "Bubblegum", src: "/design-system/project-patterns/bubblegum.svg" },
  { slug: "rust", name: "Rust", src: "/design-system/project-patterns/rust.svg" },
  { slug: "twilight", name: "Twilight", src: "/design-system/project-patterns/twilight.svg" },
  { slug: "lime-punch", name: "Lime Punch", src: "/design-system/project-patterns/lime-punch.svg" },
  { slug: "spice", name: "Spice", src: "/design-system/project-patterns/spice.svg" },
  {
    slug: "pastel-dream",
    name: "Pastel Dream",
    src: "/design-system/project-patterns/pastel-dream.svg",
  },
  { slug: "deep-sea", name: "Deep Sea", src: "/design-system/project-patterns/deep-sea.svg" },
  {
    slug: "sand-and-sky",
    name: "Sand & Sky",
    src: "/design-system/project-patterns/sand-and-sky.svg",
  },
  { slug: "electric", name: "Electric", src: "/design-system/project-patterns/electric.svg" },
] as const satisfies readonly ProjectPatternItem[];

export type ProjectPatternSlug = (typeof PROJECT_PATTERNS)[number]["slug"];

export const projectPatternSlugs = PROJECT_PATTERNS.map((p) => p.slug) as unknown as [
  ProjectPatternSlug,
  ...ProjectPatternSlug[],
];

const PATTERN_BY_SLUG: ReadonlyMap<string, ProjectPatternItem> = new Map(
  PROJECT_PATTERNS.map((p) => [p.slug, p]),
);

export function findProjectPattern(slug: string | null | undefined): ProjectPatternItem | null {
  if (!slug) return null;
  return PATTERN_BY_SLUG.get(slug) ?? null;
}

export function projectPatternSrc(slug: string | null | undefined): string | null {
  return findProjectPattern(slug)?.src ?? null;
}
