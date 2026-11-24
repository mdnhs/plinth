import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { declaredValues } from "../support/declared-css";
import { toastFigma, toastLayout, toastTitleStyle } from "../../src/shared/ui/toast/toast.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const types = ["success", "error", "info"] as const;
const RING = /0px 0px 0px 3px$/;

const frame = (page: Page, id: string) => page.locator(`[data-figma="${id}"]`);
const toastIn = (page: Page, id: string) => frame(page, id).locator('[data-slot="toast"]');
const slot = (page: Page, id: string, name: string) =>
  toastIn(page, id).locator(`[data-slot="toast-${name}"]`);
const region = (page: Page) => page.getByRole("region", { name: "Notifications" });
/** Waits for the toasts' entry animation (slide-in) to end before measuring them. */
const settle = (page: Page) =>
  region(page).evaluate((el) =>
    Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)),
  );

for (const type of types) {
  for (const theme of themes) {
    test(`[DSN-067] Type=${type} matches Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      const id = `toast-${type}`;
      await page.goto("/dev/components#toast");
      await expectMatchesFigma(toastIn(page, id), toastFigma.root, theme);
      await expectMatchesFigma(slot(page, id, "icon"), toastFigma[type], theme);
      await expectMatchesFigma(slot(page, id, "text"), toastFigma.text, theme);
      await expectMatchesFigma(slot(page, id, "title"), toastFigma.title, theme);
      await expectMatchesFigma(slot(page, id, "description"), toastFigma.description, theme);
      await expectMatchesFigma(slot(page, id, "action"), toastFigma.action, theme);
      await expectMatchesFigma(slot(page, id, "close"), toastFigma.close, theme);
      const title = await slot(page, id, "title").evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          family: s.fontFamily,
          size: s.fontSize,
          weight: s.fontWeight,
          ls: s.letterSpacing,
        };
      });
      expect(title.family).toMatch(/Bricolage/);
      expect([title.size, title.weight, title.ls]).toEqual([
        toastTitleStyle.fontSize,
        toastTitleStyle.fontWeight,
        toastTitleStyle.letterSpacing,
      ]);
    });
  }

  test(`[DSN-066] Type=${type} matches the Figma baseline outside its text`, async ({ page }) => {
    await page.goto("/dev/components#toast");
    await applyTheme(page, light);
    // Figma's Shadow/md bleed renders darker than Chrome's identical box-shadow (as for Toast / Copied,
    // docs/figma-issues.md): only the toast box is compared; the shadow value is checked strictly above.
    const id = `toast-${type}`;
    await expectScreenshotMatchesFigma(frame(page, id), id, { maskOutside: toastIn(page, id) });
  });

  test(`[DSN-066] Type=${type} children sit at the Figma positions`, async ({ page }) => {
    const id = `toast-${type}`;
    await page.goto("/dev/components#toast");
    const o = (await toastIn(page, id).boundingBox())!;
    for (const [name, [x, y]] of Object.entries(toastLayout)) {
      const b = (await slot(page, id, name).boundingBox())!;
      expect([b.x - o.x, b.y - o.y], name).toEqual([x, y]);
    }
    const close = (await slot(page, id, "close").locator("svg").boundingBox())!;
    expect([close.width, close.height]).toEqual([16, 16]);
  });
}

test("[DSN-066] the Undo label's natural width is Figma's whole-pixel 36 rounded down by at most 1px", async ({
  page,
}) => {
  await page.goto("/dev/components#toast");
  const width = await slot(page, "toast-natural", "action").evaluate(
    (el) => el.getBoundingClientRect().width,
  );
  expect(width).toBeGreaterThan(35);
  expect(width).toBeLessThanOrEqual(36);
});

test("[DSN-068] roles: error is an alert, success and info are status messages; icons decorative", async ({
  page,
}) => {
  await page.goto("/dev/components#toast");
  await expect(toastIn(page, "toast-error")).toHaveAttribute("role", "alert");
  await expect(toastIn(page, "toast-success")).toHaveAttribute("role", "status");
  await expect(toastIn(page, "toast-info")).toHaveAttribute("role", "status");
  await expect(slot(page, "toast-info", "icon").locator("svg")).toHaveAttribute(
    "aria-hidden",
    "true",
  );
  await expect(toastIn(page, "toast-minimal").getByRole("button")).toHaveCount(0);
});

test("[DSN-068] Undo and Dismiss are reachable by keyboard and show the accent focus ring", async ({
  page,
}) => {
  await page.goto("/dev/components#toast");
  await applyTheme(page, light);
  const undo = slot(page, "toast-success", "action");
  const close = slot(page, "toast-success", "close");
  await undo.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(undo).toBeFocused();
  expect(await undo.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  await page.keyboard.press("Tab");
  await expect(close).toBeFocused();
  await expect(close).toHaveAccessibleName("Dismiss notification");
  expect(await close.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  // The ring adds no border: the toast keeps its Figma layout while focused.
  const b = (await close.boundingBox())!;
  expect([b.width, b.height]).toEqual([16, 16]);
});

test.describe("toast() and Toaster", () => {
  test("[DSN-068] toast() shows the toast in the polite live region, bottom-right 24px from the edges", async ({
    page,
  }) => {
    await page.goto("/dev/components#toast");
    await expect(region(page)).toHaveAttribute("aria-live", "polite");
    await page.getByRole("button", { name: "Show error toast" }).click();
    const shown = region(page).getByRole("alert");
    await settle(page);
    await expect(shown).toContainText("Experience published");
    const b = (await shown.boundingBox())!;
    const vp = page.viewportSize()!;
    expect([vp.width - (b.x + b.width), vp.height - (b.y + b.height), b.width]).toEqual([
      24, 24, 360,
    ]);
  });

  test("[DSN-068] the region's fixed offsets add the iOS safe-area insets (desktop: exactly 24px)", async ({
    page,
  }) => {
    await page.goto("/dev/components#toast");
    const css = await region(page).evaluate((el) => [
      getComputedStyle(el).bottom,
      getComputedStyle(el).right,
    ]);
    expect(css).toEqual(["24px", "24px"]);
    for (const [prop, inset] of [
      ["bottom", "env(safe-area-inset-bottom"],
      ["right", "env(safe-area-inset-right"],
    ] as const) {
      const declared = await declaredValues(region(page), prop);
      expect(declared.length, prop).toBeGreaterThan(0);
      for (const v of declared) expect(v, prop).toContain(inset);
    }
  });

  test("[DSN-068] toasts stack with the Figma 16px gap", async ({ page }) => {
    await page.goto("/dev/components#toast");
    await page.getByRole("button", { name: "Show info toast" }).click();
    await page.getByRole("button", { name: "Show success toast" }).click();
    const toasts = region(page).locator('[data-slot="toast"]');
    await expect(toasts).toHaveCount(2);
    await settle(page);
    const a = (await toasts.nth(0).boundingBox())!;
    const b = (await toasts.nth(1).boundingBox())!;
    expect(b.y - (a.y + a.height)).toBe(16);
  });

  test("[DSN-068] it dismisses itself after 5s; hover and focus pause the timer", async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto("/dev/components#toast");
    await page.getByRole("button", { name: "Show success toast" }).click();
    const shown = region(page).getByRole("status");
    await expect(shown).toBeVisible();
    await page.clock.runFor(2000);
    await shown.hover();
    await page.clock.runFor(10000);
    await expect(shown).toBeVisible();
    await page.mouse.move(0, 0);
    // The installed clock also flows in real time between steps, so the checks keep ~1s of slack.
    await page.clock.runFor(2000);
    await expect(shown).toBeVisible();
    await page.clock.runFor(1100);
    await expect(region(page).locator('[data-slot="toast"]')).toHaveCount(0);

    await page.getByRole("button", { name: "Show success toast" }).click();
    await region(page).getByRole("button", { name: "Undo" }).focus();
    await page.clock.runFor(10000);
    await expect(region(page).getByRole("status")).toBeVisible();
    await page.getByRole("button", { name: "Show info toast" }).focus();
    await page.clock.runFor(5100);
    await expect(region(page).locator('[data-slot="toast"]')).toHaveCount(0);
  });

  // Review round 1: removing the toast under the pointer or with the focus must not leave timers paused.
  const gone = (page: Page) => expect(region(page).locator('[data-slot="toast"]')).toHaveCount(0);

  test("[DSN-068] after a mouse click on Dismiss, the next toast still auto-dismisses after 5s", async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto("/dev/components#toast");
    await page.getByRole("button", { name: "Show info toast" }).click();
    await region(page).getByRole("button", { name: "Dismiss notification" }).click();
    await gone(page);
    await page.getByRole("button", { name: "Show success toast" }).click();
    await expect(region(page).getByRole("status")).toBeVisible();
    await page.clock.runFor(5100);
    await gone(page);
  });

  test("[DSN-068] after Enter on Undo or Dismiss, focus returns and the next toast auto-dismisses", async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto("/dev/components#toast");
    const opener = page.getByRole("button", { name: "Show success toast" });
    for (const name of ["Undo", "Dismiss notification"]) {
      await opener.focus();
      await page.keyboard.press("Enter");
      await region(page).getByRole("button", { name }).focus();
      await page.keyboard.press("Enter");
      await gone(page);
      await expect(opener).toBeFocused();
      await page.getByRole("button", { name: "Show info toast" }).click();
      await expect(region(page).getByRole("status")).toBeVisible();
      await page.mouse.move(0, 0);
      await page.clock.runFor(5100);
      await gone(page);
    }
  });

  test("[DSN-068] when the toast under the pointer is removed, the remaining toast's timer resumes", async ({
    page,
  }) => {
    await page.clock.install();
    await page.goto("/dev/components#toast");
    await page.getByRole("button", { name: "Show info toast" }).click();
    await page.getByRole("button", { name: "Show success toast" }).click();
    await settle(page);
    const toasts = region(page).locator('[data-slot="toast"]');
    // Hover the upper toast, then dismiss it from the keyboard: the pointer stays over the empty space.
    await toasts.first().hover();
    await toasts.first().getByRole("button", { name: "Dismiss notification" }).focus();
    await page.keyboard.press("Enter");
    await expect(toasts).toHaveCount(1);
    await page.clock.runFor(5100);
    await gone(page);
  });

  test("[DSN-068] the dismiss button removes the toast", async ({ page }) => {
    await page.goto("/dev/components#toast");
    await page.getByRole("button", { name: "Show info toast" }).click();
    await region(page).getByRole("button", { name: "Dismiss notification" }).click();
    await expect(region(page).locator('[data-slot="toast"]')).toHaveCount(0);
  });

  test("[DSN-067] a live toast takes the Dark theme", async ({ page }) => {
    await page.goto("/dev/components#toast");
    const dark: E2eTheme = { mode: "dark", accent: "green" };
    await applyTheme(page, dark);
    await page.getByRole("button", { name: "Show info toast" }).click();
    await expectMatchesFigma(region(page).locator('[data-slot="toast"]'), toastFigma.root, dark);
  });

  test("[DSN-068] the entry animation runs only without reduced motion", async ({ page }) => {
    await page.goto("/dev/components#toast");
    await page.getByRole("button", { name: "Show info toast" }).click();
    const item = region(page).locator('[data-slot="toaster-item"]');
    expect(await item.evaluate((el) => getComputedStyle(el).animationName)).toBe("enter");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.getByRole("button", { name: "Show info toast" }).click();
    expect(await item.last().evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});
