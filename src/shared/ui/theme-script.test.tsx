import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { SystemThemeScript, modeCookieScript, systemThemeScript } from "./theme-script";

function runScript(prefersDark: boolean) {
  const listeners: Array<(e: { matches: boolean }) => void> = [];
  window.matchMedia = ((query: string) => ({
    matches: query === "(prefers-color-scheme: dark)" && prefersDark,
    media: query,
    addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => listeners.push(fn),
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  new Function(systemThemeScript)();
  return listeners;
}

afterEach(() => {
  document.documentElement.className = "";
});

describe("SystemThemeScript", () => {
  it("[SET-009] renders one inline script with no attributes React would hydrate differently", () => {
    const html = renderToStaticMarkup(<SystemThemeScript />);
    expect(html).toBe(`<script>${systemThemeScript}</script>`);
    expect(systemThemeScript).not.toContain("</");
  });

  it("[SET-009] adds the dark class when the OS prefers dark", () => {
    runScript(true);
    expect(document.documentElement.classList.contains("dark")).toBe(true);
  });

  it("[SET-009] leaves no dark class when the OS prefers light, and follows later OS changes", () => {
    const [onChange] = runScript(false);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    onChange!({ matches: true });
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    onChange!({ matches: false });
    expect(document.documentElement.classList.contains("dark")).toBe(false);
  });

  it("[SET-009] keeps the other <html> classes (font variables)", () => {
    document.documentElement.className = "font-sans antialiased";
    runScript(true);
    expect(document.documentElement.className).toBe("font-sans antialiased dark");
  });
});

describe("theme mode cookie", () => {
  it("[SET-009] a plinth-mode cookie wins over the OS preference and later OS changes", () => {
    document.cookie = "plinth-mode=light; path=/";
    const [onChange] = runScript(true);
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    onChange!({ matches: true });
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    document.cookie = "plinth-mode=; path=/; max-age=0";
  });

  it("[SET-009] modeCookieScript applies a dark cookie and does nothing without one", () => {
    new Function(modeCookieScript)();
    expect(document.documentElement.classList.contains("dark")).toBe(false);
    document.cookie = "plinth-mode=dark; path=/";
    new Function(modeCookieScript)();
    expect(document.documentElement.classList.contains("dark")).toBe(true);
    document.cookie = "plinth-mode=; path=/; max-age=0";
  });
});
