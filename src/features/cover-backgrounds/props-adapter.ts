import type { CoverBgConfigRow } from "@/server/db/schema";
import type { ThemeAccent } from "@/shared/lib/theme";

export type AccentPalette = {
  primary: string;
  secondary: string;
  bright: string;
  deep: string;
};

const ACCENT_PALETTES: Record<ThemeAccent, AccentPalette> = {
  green: { primary: "#22c55e", secondary: "#16a34a", bright: "#86efac", deep: "#14532d" },
  blue: { primary: "#3b82f6", secondary: "#2563eb", bright: "#93c5fd", deep: "#1e3a8a" },
  violet: { primary: "#8b5cf6", secondary: "#7c3aed", bright: "#c4b5fd", deep: "#4c1d95" },
  orange: { primary: "#f97316", secondary: "#ea580c", bright: "#fdba74", deep: "#7c2d12" },
  rose: { primary: "#f43f5e", secondary: "#e11d48", bright: "#fda4af", deep: "#881337" },
};

const DEFAULT_BRAND_HEXES: AccentPalette = ACCENT_PALETTES.green;

const ORIGINAL_PALETTE: AccentPalette = {
  primary: "#7c3aed",
  secondary: "#06b6d4",
  bright: "#c4b5fd",
  deep: "#1e1b4b",
};

function mixHex(hex: string, target: number, share: number): string {
  const channel = (i: number) => {
    const c = Number.parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return Math.round(c * share + target * (1 - share))
      .toString(16)
      .padStart(2, "0");
  };
  return `#${channel(0)}${channel(1)}${channel(2)}`;
}

/** Palette from one custom `#rrggbb` brand colour, using the same mix shares as `customAccentStyle`. */
export function paletteFromHex(hex: string): AccentPalette {
  return {
    primary: hex,
    secondary: mixHex(hex, 0, 0.85),
    bright: mixHex(hex, 255, 0.52),
    deep: mixHex(hex, 0, 0.42),
  };
}

export function paletteForAccent(accent: string | null | undefined): AccentPalette {
  if (accent && accent in ACCENT_PALETTES) {
    return ACCENT_PALETTES[accent as ThemeAccent];
  }
  if (accent && /^#[0-9a-f]{6}$/.test(accent)) return paletteFromHex(accent);
  return DEFAULT_BRAND_HEXES;
}

const COLOR_STOPS_SLUGS = new Set(["Aurora"]);
const THREE_COLOR_NUMBER_SLUGS = new Set(["Balatro", "LineWaves", "Scanner", "SlicedWaves"]);
const TWO_COLOR_NUMBER_SLUGS = new Set(["SoftAurora"]);
const COLOR_TWO_SLUGS = new Set(["MagicRings"]);
const COLOR_AB_SLUGS = new Set(["SideRays"]);
const TINT_SLUGS = new Set(["FaultyTerminal", "LiquidChrome"]);
const TIME_SCALE_SLUGS = new Set(["FaultyTerminal", "Prism"]);
const ANIMATION_SPEED_SLUGS = new Set(["FloatingLines"]);

const ARRAY_COLORS_SLUGS = new Set([
  "AeroShards",
  "Antigravity",
  "Ballpit",
  "ColorBends",
  "Ferrofluid",
  "FluxLines",
  "GradientASCII",
  "Grainient",
  "Hyperspeed",
  "LetterGlitch",
  "Lightfall",
  "LiquidEther",
  "MoltenMetal",
  "Orb",
  "Particles",
  "PlasmaWave",
  "Prism",
  "PrismaticBurst",
  "ShapeWaves",
  "WebThreads",
]);

/**
 * Maps Plinth's unified `coverBgConfig` (`useBrandColors`, `speed`, `intensity`, `pauseOffscreen`)
 * into the heterogeneous prop APIs of all 64 React Bits vendor components (`PRO-031`).
 */
export function buildCoverComponentProps(
  slug: string,
  config: CoverBgConfigRow,
  accent: string | null | undefined,
  paused: boolean,
): Record<string, unknown> {
  const palette = config.useBrandColors ? paletteForAccent(accent) : ORIGINAL_PALETTE;
  const speedScale = paused ? 0 : Math.max(0, Math.min(2, (config.speed / 100) * 1.6));
  const intensityScale = Math.max(0.15, Math.min(1.5, (config.intensity / 100) * 1.25));

  const props: Record<string, unknown> = {
    className: "size-full",
    style: { width: "100%", height: "100%" },
    opacity: Math.min(1, 0.35 + (config.intensity / 100) * 0.65),
    brightness: intensityScale,
    intensity: intensityScale,
    glow: intensityScale,
    strength: intensityScale,
    amplitude: intensityScale,
  };

  if (TIME_SCALE_SLUGS.has(slug)) {
    props.timeScale = speedScale;
  } else if (ANIMATION_SPEED_SLUGS.has(slug)) {
    props.animationSpeed = speedScale;
  } else {
    props.speed = speedScale;
  }

  if (COLOR_STOPS_SLUGS.has(slug)) {
    props.colorStops = [palette.secondary, palette.primary, palette.bright];
  } else if (ARRAY_COLORS_SLUGS.has(slug)) {
    props.colors = [palette.deep, palette.secondary, palette.primary, palette.bright];
    props.color = palette.primary;
  } else if (THREE_COLOR_NUMBER_SLUGS.has(slug)) {
    props.color1 = palette.primary;
    props.color2 = palette.secondary;
    props.color3 = "#09090b";
  } else if (TWO_COLOR_NUMBER_SLUGS.has(slug)) {
    props.color1 = palette.secondary;
    props.color2 = palette.bright;
  } else if (COLOR_TWO_SLUGS.has(slug)) {
    props.color = palette.primary;
    props.colorTwo = palette.bright;
  } else if (COLOR_AB_SLUGS.has(slug)) {
    props.colorA = palette.primary;
    props.colorB = palette.bright;
  } else if (TINT_SLUGS.has(slug)) {
    props.tint = palette.primary;
  } else {
    props.color = palette.primary;
    props.backgroundColor = "#09090b";
  }

  if (slug === "GridDistortion") {
    props.imageSrc = "/design-system/project-wave.jpg";
  }

  return props;
}
