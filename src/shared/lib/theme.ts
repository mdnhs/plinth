// Pure theme model shared by the server layout and the client switcher. No request or DOM access here.

export const themeModes = ["light", "dark"] as const;
export const themeAccents = ["green", "blue", "violet", "orange", "rose"] as const;

export type ThemeMode = (typeof themeModes)[number];
export type ThemeAccent = (typeof themeAccents)[number];
export type Theme = { mode: ThemeMode; accent: ThemeAccent };

/** The owner's saved theme (site settings) may also follow the visitor's OS: `system`. */
export const siteThemeModes = [...themeModes, "system"] as const;
export type SiteThemeMode = (typeof siteThemeModes)[number];
/** `custom` is the owner's own `#rrggbb` brand colour; when set it replaces the preset `accent`. */
export type SiteTheme = { mode: SiteThemeMode; accent: ThemeAccent; custom?: string | null };

export const customAccentPattern = /^#[0-9a-f]{6}$/;

/**
 * CSS variables for a custom accent: the 500 step is the colour itself, lighter steps mix toward white and
 * darker steps toward black (the presets' own ramp is hand-picked; this is the closest derived one).
 */
export function customAccentStyle(hex: string): Record<string, string> {
  const mix = (target: "white" | "black", pct: number) =>
    `color-mix(in oklab, ${hex} ${pct}%, ${target})`;
  return {
    "--accent-50": mix("white", 8),
    "--accent-100": mix("white", 16),
    "--accent-200": mix("white", 32),
    "--accent-300": mix("white", 52),
    "--accent-400": mix("white", 76),
    "--accent-500": hex,
    "--accent-600": mix("black", 85),
    "--accent-700": mix("black", 70),
    "--accent-800": mix("black", 56),
    "--accent-900": mix("black", 42),
    "--accent-950": mix("black", 26),
  };
}

export const defaultTheme: Theme = { mode: "light", accent: "green" };

/** Dev/admin override cookies. Public pages ignore them and use the owner's saved theme (SET-011). */
export const themeCookies = { mode: "plinth-mode", accent: "plinth-accent" } as const;

function pick<T extends string>(allowed: readonly T[], raw: unknown, fallback: T): T {
  // Exact match against a fixed allow-list: raw cookie text is never passed through.
  return typeof raw === "string" && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback;
}

export function parseTheme(raw: { mode?: string; accent?: string }): Theme {
  return {
    mode: pick(themeModes, raw.mode, defaultTheme.mode),
    accent: pick(themeAccents, raw.accent, defaultTheme.accent),
  };
}

/**
 * Attributes for `<html>`. `system` renders no class: the inline system-theme script (SystemThemeScript) adds
 * `dark` from prefers-color-scheme before first paint.
 */
export function themeAttributes(theme: Theme | SiteTheme): {
  className: string;
  "data-accent": string;
  style?: Record<string, string>;
} {
  const custom =
    "custom" in theme && theme.custom && customAccentPattern.test(theme.custom)
      ? theme.custom
      : null;
  return {
    className: theme.mode === "dark" ? "dark" : "",
    "data-accent": custom ? "custom" : theme.accent,
    ...(custom ? { style: customAccentStyle(custom) } : {}),
  };
}
