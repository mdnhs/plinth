import { cookies } from "next/headers";
import { getSiteSettings, type SiteSettings } from "@/features/site-settings";
import {
  parseTheme,
  themeAccents,
  themeCookies,
  themeModes,
  type SiteTheme,
  type Theme,
} from "@/shared/lib/theme";

/** Pure mapping from saved settings to the public theme (unit-tested without the Next cache). */
type SavedTheme = Pick<SiteSettings, "mode" | "accent"> & { accentCustom?: string | null };

export function publicThemeFrom(settings: SavedTheme): SiteTheme {
  return {
    mode: settings.mode,
    accent: settings.accent,
    ...(settings.accentCustom ? { custom: settings.accentCustom } : {}),
  };
}

/**
 * Pure mapping for the admin theme (ADM-002): override cookies win per field when valid against the
 * allow-list; otherwise each field falls back to the saved site theme (`system` included).
 */
export function adminThemeFrom(
  cookieValues: { mode?: string; accent?: string },
  saved: SavedTheme,
): SiteTheme {
  const mode =
    typeof cookieValues.mode === "string" &&
    (themeModes as readonly string[]).includes(cookieValues.mode)
      ? (cookieValues.mode as SiteTheme["mode"])
      : saved.mode;
  const cookieAccent =
    typeof cookieValues.accent === "string" &&
    (themeAccents as readonly string[]).includes(cookieValues.accent)
      ? (cookieValues.accent as SiteTheme["accent"])
      : null;
  // A valid override cookie picks a preset and so drops the saved custom colour.
  if (cookieAccent) return { mode, accent: cookieAccent };
  return {
    mode,
    accent: saved.accent,
    ...(saved.accentCustom ? { custom: saved.accentCustom } : {}),
  };
}

/**
 * The public site's theme (SET-009, SET-010): the owner's saved theme from the cached `getSiteSettings()` read
 * (tag `site-settings`, revalidated on save). It reads no cookies or headers, so the public layout keeps a
 * prerendered static shell. `system` is returned as is; the layout renders no class and the inline script.
 */
export async function getPublicTheme(): Promise<SiteTheme> {
  return publicThemeFrom(await getSiteSettings());
}

/**
 * The admin's theme (ADM-002): `plinth-mode` / `plinth-accent` cookies if present, otherwise the saved site
 * theme. Request-bound, used only by the `(admin)` root layout.
 */
export async function getAdminTheme(): Promise<SiteTheme> {
  const [store, saved] = await Promise.all([cookies(), getSiteSettings()]);
  return adminThemeFrom(
    {
      mode: store.get(themeCookies.mode)?.value,
      accent: store.get(themeCookies.accent)?.value,
    },
    saved,
  );
}

/**
 * The dev gallery's (and later the admin's) theme: the `plinth-mode` / `plinth-accent` override cookies, falling
 * back to light/green (SET-011). Calling it makes the caller request-bound, so only the (dev) root layout uses
 * it; public routes never do (see docs/architecture.md, "Theme on the server").
 */
export async function getRequestTheme(): Promise<Theme> {
  const store = await cookies();
  return parseTheme({
    mode: store.get(themeCookies.mode)?.value,
    accent: store.get(themeCookies.accent)?.value,
  });
}
