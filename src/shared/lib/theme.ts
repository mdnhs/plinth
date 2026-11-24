// Pure theme model shared by the server layout and the client switcher. No request or DOM access here.

export const themeModes = ["light", "dark"] as const;
export const themeAccents = ["green", "blue", "violet", "orange", "rose"] as const;

export type ThemeMode = (typeof themeModes)[number];
export type ThemeAccent = (typeof themeAccents)[number];
export type Theme = { mode: ThemeMode; accent: ThemeAccent };

export const defaultTheme: Theme = { mode: "light", accent: "green" };

/** Visitor/dev override cookies. Phase 2 reads the owner's saved theme from the database first. */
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

export function themeAttributes(theme: Theme): { className: string; "data-accent": string } {
  return {
    className: theme.mode === "dark" ? "dark" : "",
    "data-accent": theme.accent,
  };
}
