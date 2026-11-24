import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { declaredValues } from "../support/declared-css";
import {
  backToTopFigma as f,
  backToTopLayout as L,
  backToTopOffset,
} from "../../src/shared/ui/back-to-top/back-to-top.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page) => page.locator('[data-figma="back-to-top"]');
const staticRoot = (page: Page) => frame(page).locator('[data-slot="back-to-top"]');
// The live instance is the one outside the static frame.
const liveRoot = (page: Page) =>
  page.locator('[data-slot="back-to-top"]:not([data-figma="back-to-top"] *)');
const liveButton = (page: Page) => liveRoot(page).locator("button");

async function mountLive(page: Page) {
  await page.goto("/dev/components#back-to-top");
  await page.getByRole("button", { name: "Mount the live Back to Top" }).click();
  await expect(liveRoot(page)).toHaveCount(1);
}

test("[DSN-111] matches the Figma baseline outside its text (tooltip shown)", async ({ page }) => {
  await page.goto("/dev/components#back-to-top");
  await applyTheme(page, light);
  // Measured: 12 off the arcs (budget 12 = 8 + 1 icon); the button's two bottom arc bands differ by 28 and 17
  // (cap 16): they lie in the Shadow/md bleed, which Figma renders darker than Chrome's identical box-shadow
  // (as for the toasts and sheets). cornerCap 30 for this spec only; the radius (9999), the 1px `border`
  // and the shadow value are strict ([DSN-112]), the position and icon box are spec-checked.
  await expectScreenshotMatchesFigma(frame(page), "back-to-top", { cornerCap: 30 });
});

for (const theme of themes) {
  test(`[DSN-112] geometry and styles equal Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#back-to-top");
    await expectMatchesFigma(staticRoot(page), f.root, theme);
    await expectMatchesFigma(
      staticRoot(page).locator('[data-slot="back-to-top-tooltip"]'),
      f.tooltip,
      theme,
    );
    await expectMatchesFigma(staticRoot(page).locator("button"), f.button, theme);
  });
}

test("[DSN-111] the button sits at Figma's position under the tooltip; the 20px icon is centred", async ({
  page,
}) => {
  await page.goto("/dev/components#back-to-top");
  const r = (await frame(page).boundingBox())!;
  const t = (await staticRoot(page).locator('[data-slot="back-to-top-tooltip"]').boundingBox())!;
  const b = (await staticRoot(page).locator("button").boundingBox())!;
  const i = (await staticRoot(page).locator("button svg").boundingBox())!;
  expect([t.x - r.x, t.y - r.y]).toEqual([...L.tooltip]);
  expect([b.x - r.x, b.y - r.y]).toEqual([...L.button]);
  expect([i.x - b.x, i.y - b.y, i.width, i.height]).toEqual([...L.icon, L.iconSize, L.iconSize]);
});

test.describe("live Back to Top", () => {
  test("[DSN-113] hidden (not visible, not focusable) before one screen of scroll", async ({
    page,
  }) => {
    await mountLive(page);
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect(liveRoot(page)).toHaveAttribute("data-state", "hidden");
    await expect(liveButton(page)).toBeHidden();
    expect(await liveRoot(page).evaluate((el) => getComputedStyle(el).visibility)).toBe("hidden");
    expect(await liveRoot(page).evaluate((el) => (el as HTMLElement).inert)).toBe(true);
    // Not focusable: focusing does nothing, and Tab never lands on it.
    await liveButton(page).evaluate((el: HTMLElement) => el.focus());
    await expect(liveButton(page)).not.toBeFocused();
    await page.locator("body").focus();
    for (let i = 0; i < 6; i++) {
      await page.keyboard.press("Tab");
      await expect(liveButton(page)).not.toBeFocused();
    }
    // Just under one screen: still hidden.
    await page.evaluate(() => window.scrollTo(0, innerHeight - 1));
    await page.waitForTimeout(100);
    await expect(liveRoot(page)).toHaveAttribute("data-state", "hidden");
  });

  test("[DSN-113] appears after one screen at the bottom-right, reachable with Tab, named Back to top", async ({
    page,
  }) => {
    await mountLive(page);
    await page.evaluate(() => window.scrollTo(0, innerHeight));
    await expect(liveRoot(page)).toHaveAttribute("data-state", "visible");
    await expect(liveButton(page)).toBeVisible();
    await expect(page.getByRole("button", { name: "Back to top" }).last()).toBeVisible();
    const b = (await liveButton(page).boundingBox())!;
    const vp = page.viewportSize()!;
    expect(
      [vp.width - (b.x + b.width), vp.height - (b.y + b.height)],
      JSON.stringify({ b, vp }),
    ).toEqual([backToTopOffset, backToTopOffset]);
    // Fades in: opacity and visibility transition.
    const t = await liveRoot(page).evaluate((el) => [
      getComputedStyle(el).transitionProperty,
      getComputedStyle(el).transitionDuration,
    ]);
    expect(t).toEqual(["opacity, visibility", "0.2s"]);
    // Keyboard: focus shows the ring and the tooltip.
    await liveButton(page).focus();
    await page.keyboard.press("Shift+Tab");
    await page.keyboard.press("Tab");
    await expect(liveButton(page)).toBeFocused();
    const tip = liveRoot(page).locator('[data-slot="back-to-top-tooltip"]');
    await expect(tip).toBeVisible();
    expect(await liveButton(page).evaluate((el) => getComputedStyle(el).boxShadow)).toContain(
      "0px 0px 0px 3px",
    );
  });

  test("[DSN-111] the tooltip shows on hover only", async ({ page }) => {
    await mountLive(page);
    await page.evaluate(() => window.scrollTo(0, innerHeight * 2));
    const tip = liveRoot(page).locator('[data-slot="back-to-top-tooltip"]');
    await expect(liveButton(page)).toBeVisible();
    await expect(tip).toBeHidden();
    await liveButton(page).hover();
    await expect(tip).toBeVisible();
    await page.mouse.move(10, 10);
    await expect(tip).toBeHidden();
  });

  test("[DSN-111] clicking scrolls back to the top smoothly, then it hides", async ({ page }) => {
    await mountLive(page);
    await page.evaluate(() => window.scrollTo(0, innerHeight * 3));
    await expect(liveButton(page)).toBeVisible();
    await liveButton(page).click();
    // Smooth: the next frames are between the start and the top.
    const mid = await page.evaluate(
      () =>
        new Promise<number>((r) =>
          requestAnimationFrame(() => requestAnimationFrame(() => r(scrollY))),
        ),
    );
    expect(mid).toBeGreaterThan(0);
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0);
    await expect(liveRoot(page)).toHaveAttribute("data-state", "hidden");
  });

  test.describe("reduced motion", () => {
    test.use({ reducedMotion: "reduce" });

    test("[DSN-113] no smooth scroll and no fade", async ({ page }) => {
      await mountLive(page);
      await page.evaluate(() => window.scrollTo(0, innerHeight * 3));
      await expect(liveRoot(page)).toHaveAttribute("data-state", "visible");
      expect(await liveRoot(page).evaluate((el) => getComputedStyle(el).transitionDuration)).toBe(
        "0s",
      );
      // Visible at once: full opacity right after the state flips.
      expect(await liveRoot(page).evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
      await liveButton(page).click();
      expect(await page.evaluate(() => scrollY)).toBe(0);
    });
  });
});

test("[DSN-113] the fixed offsets add the iOS safe-area insets (0 on desktop: exactly 24px)", async ({
  page,
}) => {
  await mountLive(page);
  const css = await liveRoot(page).evaluate((el) => [
    getComputedStyle(el).bottom,
    getComputedStyle(el).right,
  ]);
  expect(css).toEqual([`${backToTopOffset}px`, `${backToTopOffset}px`]);
  for (const [prop, inset] of [
    ["bottom", "env(safe-area-inset-bottom"],
    ["right", "env(safe-area-inset-right"],
  ] as const) {
    const declared = await declaredValues(liveRoot(page), prop);
    expect(declared.length, prop).toBeGreaterThan(0);
    for (const v of declared) expect(v, prop).toContain(inset);
  }
});

test("[DSN-113] the root viewport meta has viewport-fit=cover (env() insets are 0 without it on iOS)", async ({
  page,
}) => {
  await page.goto("/dev/components#back-to-top");
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
    "content",
    /width=device-width, initial-scale=1.*viewport-fit=cover/,
  );
});
