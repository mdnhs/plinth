import { test as base, type Page } from "@playwright/test";

// Everything else (expect, types) comes from Playwright unchanged; the local `test` shadows the star export.
export * from "@playwright/test";

/** Set on <html> by the gallery's GalleryHydrated client component, after React has hydrated the page. */
export const galleryHydratedAttribute = "data-gallery-hydrated";

/**
 * Waits until the gallery page has hydrated: before that the server HTML is visible and focusable, but
 * React's event handlers (Radix keyboard handling, onClick) are not attached yet, so an early key press or
 * click is lost. That was the cause of the intermittent full-run failures (DSN-083 arrow keys, Dialog).
 * Pages other than the gallery are not waited for.
 */
export async function waitForGalleryHydration(page: Page): Promise<void> {
  const url = page.url();
  if (!/^https?:/.test(url) || !new URL(url).pathname.startsWith("/dev/components")) return;
  await page.locator(`html[${galleryHydratedAttribute}]`).waitFor({ state: "attached" });
}

/**
 * Design-system specs import `test` from here: `page.goto` and `page.reload` (applyTheme reloads) return
 * only once the gallery has hydrated, so no spec needs a sleep or a retry to act on the page. With
 * JavaScript disabled (`test.use({ javaScriptEnabled: false })`) nothing hydrates, so nothing is waited for.
 */
export const test = base.extend({
  page: async ({ page, javaScriptEnabled }, provide) => {
    if (javaScriptEnabled === false) {
      await provide(page);
      return;
    }
    const goto = page.goto.bind(page);
    const reload = page.reload.bind(page);
    page.goto = async (url, options) => {
      const response = await goto(url, options);
      await waitForGalleryHydration(page);
      return response;
    };
    page.reload = async (options) => {
      const response = await reload(options);
      await waitForGalleryHydration(page);
      return response;
    };
    await provide(page);
  },
});
