import { expect, type Page } from "@playwright/test";
import { themeAccents, themeCookies, type ThemeAccent } from "../../src/shared/lib/theme";

export type E2eTheme = { mode: "light" | "dark"; accent: string };

function assertAccent(accent: string): asserts accent is ThemeAccent {
  if (!(themeAccents as readonly string[]).includes(accent))
    throw new Error(`unknown accent "${accent}" (expected one of ${themeAccents.join(", ")})`);
}

/**
 * Puts the theme in the cookies the server reads (plinth-mode, plinth-accent) and reloads the page if
 * <html> does not already carry it. The page must already be on the app's origin.
 */
export async function applyTheme(page: Page, theme: E2eTheme): Promise<void> {
  assertAccent(theme.accent);
  const url = page.url();
  if (!/^https?:/.test(url))
    throw new Error("applyTheme needs a page that has navigated to the app");
  await page.context().addCookies([
    { name: themeCookies.mode, value: theme.mode, url },
    { name: themeCookies.accent, value: theme.accent, url },
  ]);
  const current = await page.evaluate(() => ({
    dark: document.documentElement.classList.contains("dark"),
    accent: document.documentElement.dataset.accent,
  }));
  if (current.dark !== (theme.mode === "dark") || current.accent !== theme.accent) {
    await page.reload();
  }
  const html = page.locator("html");
  if (theme.mode === "dark") await expect(html).toHaveClass(/(^|\s)dark(\s|$)/);
  else await expect(html).not.toHaveClass(/(^|\s)dark(\s|$)/);
  await expect(html).toHaveAttribute("data-accent", theme.accent);
}
