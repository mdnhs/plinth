import { beforeEach, describe, expect, it, vi } from "vitest";

const getSiteSettings = vi.fn();
const cookies = vi.fn();
vi.mock("@/features/site-settings", () => ({ getSiteSettings: () => getSiteSettings() }));
vi.mock("next/headers", () => ({ cookies: () => cookies() }));

const { getPublicTheme, getRequestTheme, publicThemeFrom } = await import("./theme");

const jar = (values: Record<string, string>) => ({
  get: (name: string) => (name in values ? { name, value: values[name] } : undefined),
});

beforeEach(() => {
  getSiteSettings.mockReset();
  cookies.mockReset();
});

describe("getPublicTheme", () => {
  it("[SET-009] returns the saved mode and accent from the cached settings read", async () => {
    getSiteSettings.mockResolvedValue({ mode: "dark", accent: "violet", title: "x", version: 3 });
    await expect(getPublicTheme()).resolves.toEqual({ mode: "dark", accent: "violet" });
  });

  it("[SET-009] keeps system as is (the layout renders no class plus the inline script)", async () => {
    getSiteSettings.mockResolvedValue({ mode: "system", accent: "green" });
    await expect(getPublicTheme()).resolves.toEqual({ mode: "system", accent: "green" });
  });

  it("[SET-010] reads no cookies or headers", async () => {
    getSiteSettings.mockResolvedValue({ mode: "light", accent: "rose" });
    await getPublicTheme();
    expect(cookies).not.toHaveBeenCalled();
  });

  it("[SET-012] the mapping follows whatever the settings read returns next", () => {
    expect(publicThemeFrom({ mode: "light", accent: "blue" })).toEqual({
      mode: "light",
      accent: "blue",
    });
    expect(publicThemeFrom({ mode: "dark", accent: "orange" })).toEqual({
      mode: "dark",
      accent: "orange",
    });
  });
});

describe("getRequestTheme", () => {
  it("[SET-011] dev/admin theme comes from the override cookies, never from settings", async () => {
    cookies.mockResolvedValue(jar({ "plinth-mode": "dark", "plinth-accent": "violet" }));
    await expect(getRequestTheme()).resolves.toEqual({ mode: "dark", accent: "violet" });
    expect(getSiteSettings).not.toHaveBeenCalled();
  });

  it("[SET-011] without cookies it falls back to light and green", async () => {
    cookies.mockResolvedValue(jar({}));
    await expect(getRequestTheme()).resolves.toEqual({ mode: "light", accent: "green" });
  });
});
