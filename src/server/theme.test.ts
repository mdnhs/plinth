import { beforeEach, describe, expect, it, vi } from "vitest";

const getSiteSettings = vi.fn();
const cookies = vi.fn();
const headers = vi.fn();
const draftMode = vi.fn();
vi.mock("@/features/site-settings", () => ({ getSiteSettings: () => getSiteSettings() }));
vi.mock("next/headers", () => ({
  cookies: () => cookies(),
  headers: () => headers(),
  draftMode: () => draftMode(),
}));

const { adminThemeFrom, getAdminTheme, getPublicTheme, getRequestTheme, publicThemeFrom } =
  await import("./theme");

const jar = (values: Record<string, string>) => ({
  get: (name: string) => (name in values ? { name, value: values[name] } : undefined),
});

beforeEach(() => {
  getSiteSettings.mockReset();
  cookies.mockReset();
  headers.mockReset();
  draftMode.mockReset();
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

  it("[SET-010] never touches request data: it works when cookies(), headers() and draftMode() would throw", async () => {
    const outsideRequest = () => {
      throw new Error("request data read during prerendering");
    };
    cookies.mockImplementation(outsideRequest);
    headers.mockImplementation(outsideRequest);
    draftMode.mockImplementation(outsideRequest);
    getSiteSettings.mockResolvedValue({ mode: "light", accent: "rose" });
    await expect(getPublicTheme()).resolves.toEqual({ mode: "light", accent: "rose" });
    expect(cookies).not.toHaveBeenCalled();
    expect(headers).not.toHaveBeenCalled();
    expect(draftMode).not.toHaveBeenCalled();
  });

  it("[SET-012] each call reads settings again, so a revalidated cache entry is picked up", async () => {
    getSiteSettings.mockResolvedValueOnce({ mode: "light", accent: "blue" });
    getSiteSettings.mockResolvedValueOnce({ mode: "dark", accent: "orange" });
    await expect(getPublicTheme()).resolves.toEqual({ mode: "light", accent: "blue" });
    await expect(getPublicTheme()).resolves.toEqual({ mode: "dark", accent: "orange" });
    expect(getSiteSettings).toHaveBeenCalledTimes(2);
  });

  it("[SET-009] passes only mode and accent on (no other settings field reaches the layout)", () => {
    expect(
      publicThemeFrom({ mode: "dark", accent: "orange", title: "t", version: 2 } as never),
    ).toStrictEqual({ mode: "dark", accent: "orange" });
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

describe("getAdminTheme", () => {
  it("[ADM-002] the override cookies win when present", async () => {
    cookies.mockResolvedValue(jar({ "plinth-mode": "dark", "plinth-accent": "rose" }));
    getSiteSettings.mockResolvedValue({ mode: "light", accent: "blue" });
    await expect(getAdminTheme()).resolves.toEqual({ mode: "dark", accent: "rose" });
  });

  it("[ADM-002] without cookies it is the saved site theme, system included", async () => {
    cookies.mockResolvedValue(jar({}));
    getSiteSettings.mockResolvedValue({ mode: "system", accent: "orange", title: "t" });
    await expect(getAdminTheme()).resolves.toStrictEqual({ mode: "system", accent: "orange" });
  });

  it("[ADM-002] each cookie overrides only its own field; the other comes from the saved theme", () => {
    expect(adminThemeFrom({ mode: "dark" }, { mode: "light", accent: "violet" })).toEqual({
      mode: "dark",
      accent: "violet",
    });
    expect(adminThemeFrom({ accent: "blue" }, { mode: "system", accent: "green" })).toEqual({
      mode: "system",
      accent: "blue",
    });
  });

  it("[ADM-002] hostile or unknown cookie values are ignored (allow-list, as SET-011)", () => {
    expect(
      adminThemeFrom(
        { mode: 'dark" onload="x', accent: "system" },
        { mode: "light", accent: "green" },
      ),
    ).toEqual({ mode: "light", accent: "green" });
    // "system" is a saved-settings mode only; the cookie allow-list is light|dark.
    expect(adminThemeFrom({ mode: "system" }, { mode: "dark", accent: "green" }).mode).toBe("dark");
  });
});
