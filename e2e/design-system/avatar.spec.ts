import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { avatarFigma } from "../../src/shared/ui/avatar/avatar.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const sizes = [24, 32, 40, 48] as const;
const types = ["image", "initials"] as const;

const frame = (page: Page, t: string, size: number) =>
  page.locator(`[data-figma="avatar-${t}-${size}"]`);
const avatar = (page: Page, t: string, size: number) =>
  frame(page, t, size).locator('[data-slot="avatar"]');

for (const theme of themes) {
  for (const t of types) {
    for (const size of sizes) {
      test(`[DSN-103] ${t} ${size} matches Figma in ${theme.mode}/${theme.accent}`, async ({
        page,
      }) => {
        await page.goto("/dev/components#avatar");
        const key = `${t}${size}` as keyof typeof avatarFigma;
        await expectMatchesFigma(avatar(page, t, size), avatarFigma[key], theme);
        if (t === "image")
          await expectMatchesFigma(
            avatar(page, t, size).locator("img"),
            avatarFigma[`picture${size}` as keyof typeof avatarFigma],
            theme,
          );
      });
    }
  }
}

for (const t of types) {
  for (const size of sizes) {
    test(`[DSN-102] ${t} ${size} matches the Figma baseline outside its text`, async ({ page }) => {
      await page.goto("/dev/components#avatar");
      await applyTheme(page, light);
      // Image: the picture box is masked (Figma and Chrome resample differently, Figma image fills carry
      // filters); its source, object-fit and box are asserted below and in the strict layer, so the circle
      // crop, local src and cover are still guarded.
      await expectScreenshotMatchesFigma(
        frame(page, t, size),
        `avatar-${t}-${size}`,
        t === "image" ? { maskImages: true } : {},
      );
    });
  }
}

for (const size of sizes) {
  test(`[DSN-102] image ${size}: local source, object-fit cover, fills the ${size}px circle`, async ({
    page,
  }) => {
    await page.goto("/dev/components#avatar");
    const img = avatar(page, "image", size).locator("img");
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.currentSrc)).not.toBe("");
    const src = await img.evaluate((el: HTMLImageElement) => el.currentSrc);
    expect(src).toMatch(
      /(\/design-system\/avatar-owner\.png|\/_next\/image\?url=%2Fdesign-system%2Favatar-owner\.png)/,
    );
    expect(new URL(src).origin).toBe(new URL(page.url()).origin);
    expect(src).not.toContain("figma.com");
    expect(await img.evaluate((el) => getComputedStyle(el).objectFit)).toBe("cover");
    expect(
      await img.evaluate((el: HTMLImageElement) => [
        el.offsetWidth,
        el.offsetHeight,
        el.offsetLeft,
        el.offsetTop,
      ]),
    ).toEqual([size, size, 0, 0]);
    // The circle clips the picture.
    expect(await avatar(page, "image", size).evaluate((el) => getComputedStyle(el).overflow)).toBe(
      "hidden",
    );
  });

  test(`[DSN-102] initials ${size}: "SA" centred in the circle`, async ({ page }) => {
    await page.goto("/dev/components#avatar");
    const a = avatar(page, "initials", size);
    await expect(a).toHaveText("SA");
    const centred = await a.evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.display, s.alignItems, s.justifyContent];
    });
    expect(centred).toEqual(["flex", "center", "center"]); // inline-flex, blockified by the flex frame;
    const range = await a.evaluate((el) => {
      const r = document.createRange();
      r.selectNodeContents(el);
      const t = r.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      return [t.x + t.width / 2 - (b.x + b.width / 2), t.y + t.height / 2 - (b.y + b.height / 2)];
    });
    expect(Math.abs(range[0]!)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(range[1]!)).toBeLessThanOrEqual(0.5);
  });
}

test("[DSN-104] every avatar is an image named after the person", async ({ page }) => {
  await page.goto("/dev/components#avatar");
  await expect(page.locator('#avatar [role="img"][aria-label="Sourab Ahmed"]')).toHaveCount(8);
});
