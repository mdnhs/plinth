// Pure theme model shared by the server layout and the client switcher. No request or DOM access here.

export const themeModes = ["light", "dark"] as const;
export const themeAccents = ["green", "blue", "violet", "orange", "rose"] as const;

export type ThemeMode = (typeof themeModes)[number];
export type ThemeAccent = (typeof themeAccents)[number];
export type Theme = { mode: ThemeMode; accent: ThemeAccent };

/** The owner's saved theme (site settings) may also follow the visitor's OS: `system`. */
export const siteThemeModes = [...themeModes, "system"] as const;
export type SiteThemeMode = (typeof siteThemeModes)[number];
export type SiteTheme = { mode: SiteThemeMode; accent: ThemeAccent };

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
} {
  return {
    className: theme.mode === "dark" ? "dark" : "",
    "data-accent": theme.accent,
  };
}
