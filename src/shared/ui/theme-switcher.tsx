"use client";
// client: writes the theme cookies and updates <html> attributes in place, which needs the DOM.

import { useSyncExternalStore } from "react";
import {
  defaultTheme,
  parseTheme,
  themeAccents,
  themeAttributes,
  themeCookies,
  themeModes,
  type Theme,
} from "@/shared/lib/theme";

const YEAR = 60 * 60 * 24 * 365;

function readTheme(): string {
  const html = document.documentElement;
  const theme = parseTheme({
    mode: html.classList.contains("dark") ? "dark" : "light",
    accent: html.dataset.accent,
  });
  return `${theme.mode}|${theme.accent}`;
}

function subscribe(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributeFilter: ["class", "data-accent"] });
  return () => observer.disconnect();
}

function applyTheme(theme: Theme) {
  const html = document.documentElement;
  const attrs = themeAttributes(theme);
  html.classList.toggle("dark", attrs.className === "dark");
  html.dataset.accent = attrs["data-accent"];
  for (const key of ["mode", "accent"] as const) {
    document.cookie = `${themeCookies[key]}=${theme[key]}; path=/; max-age=${YEAR}; SameSite=Lax`;
  }
}

/** Dev-only theme control; the admin appearance settings replace it in a later phase. */
export function ThemeSwitcher() {
  // Server snapshot is null: nothing is checked until the client has read <html>.
  const snapshot = useSyncExternalStore(subscribe, readTheme, () => null);
  const [mode, accent] = snapshot ? (snapshot.split("|") as [Theme["mode"], Theme["accent"]]) : [];

  return (
    <div data-theme-switcher className="flex flex-wrap gap-space-6 text-label-small">
      <fieldset className="flex gap-space-3">
        <legend className="sr-only">Mode</legend>
        {themeModes.map((m) => (
          <label key={m} className="flex items-center gap-space-1">
            <input
              type="radio"
              name="plinth-mode"
              value={m}
              checked={mode === m}
              onChange={() => applyTheme({ mode: m, accent: accent ?? defaultTheme.accent })}
            />
            {m}
          </label>
        ))}
      </fieldset>
      <fieldset className="flex gap-space-3">
        <legend className="sr-only">Accent</legend>
        {themeAccents.map((a) => (
          <label key={a} className="flex items-center gap-space-1">
            <input
              type="radio"
              name="plinth-accent"
              value={a}
              checked={accent === a}
              onChange={() => applyTheme({ mode: mode ?? defaultTheme.mode, accent: a })}
            />
            {a}
          </label>
        ))}
      </fieldset>
    </div>
  );
}
