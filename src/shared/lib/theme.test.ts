import { describe, expect, it } from "vitest";
import { defaultTheme, parseTheme, themeAttributes, themeCookies } from "./theme";

describe("[DSN-007] parseTheme", () => {
  it("[DSN-007] defaults to light and green", () => {
    expect(defaultTheme).toEqual({ mode: "light", accent: "green" });
  });

  it("[DSN-007] accepts every known mode and accent", () => {
    expect(parseTheme({ mode: "dark", accent: "violet" })).toEqual({
      mode: "dark",
      accent: "violet",
    });
    for (const accent of ["green", "blue", "violet", "orange", "rose"] as const) {
      expect(parseTheme({ mode: "light", accent }).accent).toBe(accent);
    }
  });

  it("[DSN-007] missing values fall back to defaults", () => {
    expect(parseTheme({})).toEqual(defaultTheme);
    expect(parseTheme({ mode: "dark" })).toEqual({ mode: "dark", accent: "green" });
    expect(parseTheme({ accent: "rose" })).toEqual({ mode: "light", accent: "rose" });
  });

  it("[DSN-007] unknown mode or accent falls back per field", () => {
    expect(parseTheme({ mode: "sepia", accent: "blue" })).toEqual({
      mode: "light",
      accent: "blue",
    });
    expect(parseTheme({ mode: "dark", accent: "teal" })).toEqual({ mode: "dark", accent: "green" });
    expect(parseTheme({ mode: "DARK", accent: "Violet" })).toEqual(defaultTheme);
    expect(parseTheme({ mode: " dark", accent: "violet " })).toEqual(defaultTheme);
    expect(parseTheme({ mode: "", accent: "" })).toEqual(defaultTheme);
  });

  it("[DSN-007] injection attempts never reach the attributes", () => {
    const attacks = [
      'dark" onload="x',
      "dark' onload='x",
      'violet"><script>alert(1)</script>',
      "dark onload=alert(1)",
      "dark%22%20onload%3D%22x",
      "__proto__",
      "constructor",
      "toString",
    ];
    for (const raw of attacks) {
      const theme = parseTheme({ mode: raw, accent: raw });
      expect(theme).toEqual(defaultTheme);
      const attrs = themeAttributes(theme);
      expect(attrs.className).toBe("");
      expect(attrs["data-accent"]).toBe("green");
    }
  });

  it("[DSN-007] ignores non-string values defensively", () => {
    const raw = { mode: 1, accent: { toString: () => "violet" } } as unknown as {
      mode?: string;
      accent?: string;
    };
    expect(parseTheme(raw)).toEqual(defaultTheme);
  });
});

describe("[DSN-007] themeAttributes", () => {
  it("[DSN-007] dark mode maps to the dark class", () => {
    expect(themeAttributes({ mode: "dark", accent: "violet" })).toEqual({
      className: "dark",
      "data-accent": "violet",
    });
  });

  it("[DSN-007] light mode has no class", () => {
    expect(themeAttributes({ mode: "light", accent: "orange" })).toEqual({
      className: "",
      "data-accent": "orange",
    });
  });

  it("[SET-009] system mode renders no class (the inline script decides)", () => {
    expect(themeAttributes({ mode: "system", accent: "blue" })).toEqual({
      className: "",
      "data-accent": "blue",
    });
  });

  it("[DSN-007] cookie names", () => {
    expect(themeCookies).toEqual({ mode: "plinth-mode", accent: "plinth-accent" });
  });
});
