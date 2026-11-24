import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { buttonFigma } from "../../src/shared/ui/button/button.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page, v: string) => page.locator(`[data-figma="button-${v}"]`);
const button = (page: Page, v: string) => frame(page, v).getByRole("button");
const RING = /color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;

/** Forces the state the way a user would: hover(), mouse down for Pressed, keyboard focus. */
async function force(page: Page, name: string, theme: E2eTheme) {
  await page.goto("/dev/components#button");
  await applyTheme(page, theme);
  const state = name.split("-")[1];
  const target = button(page, name);
  if (state === "hover") await target.hover();
  if (state === "pressed") {
    await target.hover();
    await page.mouse.down();
  }
  if (state === "focus") await target.focus();
}

for (const name of Object.keys(buttonFigma) as (keyof typeof buttonFigma)[]) {
  for (const theme of themes) {
    test(`[DSN-025] ${name} matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
      await force(page, name, theme);
      await expectMatchesFigma(button(page, name), buttonFigma[name], theme);
    });
  }

  test(`[DSN-024] ${name} matches the Figma baseline outside its text`, async ({ page }) => {
    await force(page, name, light);
    await expectScreenshotMatchesFigma(frame(page, name), `button-${name}`);
  });
}

test("[DSN-024] Primary and Destructive have no border; Outline has the 1px input border", async ({
  page,
}) => {
  await page.goto("/dev/components#button");
  const widths = (name: string) =>
    button(page, name).evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth];
    });
  for (const name of ["primary-default", "ghost-default", "destructive-default"])
    expect(await widths(name), name).toEqual(["0px", "0px", "0px", "0px"]);
  expect(await widths("outline-default")).toEqual(["1px", "1px", "1px", "1px"]);
});

for (const variant of ["primary", "outline", "ghost", "destructive"]) {
  test(`[DSN-026] ${variant} keyboard focus shows the 3px accent ring`, async ({ page }) => {
    await page.goto("/dev/components#button");
    const target = button(page, `${variant}-focus-ring`);
    await page.keyboard.press("Tab");
    await target.focus();
    await expect(target).toBeFocused();
    expect(await target.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  });
}

test("[DSN-026] a mouse click does not show the focus ring", async ({ page }) => {
  await page.goto("/dev/components#button");
  const target = button(page, "primary-default");
  await target.click();
  await expect(target).toBeFocused();
  expect(await target.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
});

test("[DSN-026] disabled is not focusable and not clickable, with 50% opacity", async ({
  page,
}) => {
  await page.goto("/dev/components#button");
  const target = button(page, "primary-disabled");
  await expect(target).toBeDisabled();
  await page.keyboard.press("Tab");
  await expect(target).not.toBeFocused();
  await expect(target.click({ timeout: 500 })).rejects.toThrow();
  expect(await target.evaluate((el) => getComputedStyle(el).opacity)).toBe("0.5");
});

test("[DSN-026] the label is the accessible name and the icons are decorative", async ({
  page,
}) => {
  await page.goto("/dev/components#button");
  const target = button(page, "leading");
  await expect(target).toHaveAccessibleName("Copy");
  expect(
    await target.locator("svg").evaluateAll((l) => l.map((s) => s.getAttribute("aria-hidden"))),
  ).toEqual(["true", "true"]);
  const boxes = await target
    .locator("svg")
    .evaluateAll((l) => l.map((s) => s.getBoundingClientRect().width));
  expect(boxes).toEqual([16, 16]);
});

test("[DSN-026] asChild renders a link with the button surface", async ({ page }) => {
  await page.goto("/dev/components#button");
  const link = frame(page, "aschild").getByRole("link", { name: "Link button" });
  await expect(link).toBeVisible();
  expect(await link.evaluate((el) => getComputedStyle(el).borderTopWidth)).toBe("1px");
});
