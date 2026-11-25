import { cookies } from "next/headers";
import { getSiteSettings, type SiteSettings } from "@/features/site-settings";
import { parseTheme, themeCookies, type SiteTheme, type Theme } from "@/shared/lib/theme";

/** Pure mapping from saved settings to the public theme (unit-tested without the Next cache). */
export function publicThemeFrom(settings: Pick<SiteSettings, "mode" | "accent">): SiteTheme {
  return { mode: settings.mode, accent: settings.accent };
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
