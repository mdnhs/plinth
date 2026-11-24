import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { experienceCardFigma as f } from "../../src/shared/ui/experience-card/experience-card.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page, v: string) => page.locator(`[data-figma="experience-card-${v}"]`);
const card = (page: Page, v: string) => frame(page, v).locator("> div").first();

for (const state of ["open", "closed"] as const) {
  for (const theme of themes) {
    test(`[DSN-034] ${state} card and parts match Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await page.goto("/dev/components#experience-card");
      const c = card(page, state);
      await expectMatchesFigma(c, f[state], theme);
      await expectMatchesFigma(c.getByRole("heading"), f.roleText, theme);
      await expectMatchesFigma(c.getByText("Company"), f.companyText, theme);
      await expectMatchesFigma(c.getByText("Lisbon", { exact: false }), f.periodText, theme);
      await expectMatchesFigma(c.getByText("Present"), f.presentText, theme);
      await expectMatchesFigma(c.getByText("Description"), f.summaryText, theme);
      await expectMatchesFigma(
        c.getByRole("button"),
        state === "open" ? f.toggleOpen : f.toggleClosed,
        theme,
      );
      if (state === "open") {
        await expectMatchesFigma(c.getByText("Rich text content"), f.detailsText, theme);
        await expectMatchesFigma(c.locator("div.h-px"), f.separator, theme);
      }
    });
  }

  test(`[DSN-033] ${state} matches the Figma baseline outside its text`, async ({ page }) => {
    await page.goto("/dev/components#experience-card");
    await applyTheme(page, light);
    await expectScreenshotMatchesFigma(frame(page, state), `experience-card-${state}`);
  });
}

test("[DSN-033] Open shows the separator, details and View Details link; Closed does not", async ({
  page,
}) => {
  await page.goto("/dev/components#experience-card");
  const open = card(page, "open");
  await expect(open.getByText("Rich text content")).toBeVisible();
  const link = open.getByRole("link", { name: "View Details" });
  expect((await link.boundingBox())?.height).toBeCloseTo(19, 0);
  const closed = card(page, "closed");
  await expect(closed.getByRole("link")).toHaveCount(0);
  await expect(closed.getByText("Rich text content")).toHaveCount(0);
});

test("[DSN-035] the toggle opens and closes with click, Enter and Space and keeps aria-expanded", async ({
  page,
}) => {
  await page.goto("/dev/components#experience-card");
  const c = card(page, "interactive");
  const toggle = c.getByRole("button");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await expect(c.getByText("Opened details")).toHaveCount(0);
  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(c.getByText("Opened details")).toBeVisible();
  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveAccessibleName("Staff Engineer at Acme, details");
});

test("[DSN-035] keyboard focus shows the project ring on the toggle", async ({ page }) => {
  await page.goto("/dev/components#experience-card");
  const toggle = card(page, "interactive").getByRole("button");
  await page.keyboard.press("Tab");
  await toggle.focus();
  await expect(toggle).toBeFocused();
  const shadow = await toggle.evaluate((el) => getComputedStyle(el).boxShadow);
  expect(shadow).toMatch(/0px 0px 0px 3px/);
});

test("[DSN-035] with reduced motion the details appear immediately", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/dev/components#experience-card");
  const c = card(page, "interactive");
  await c.getByRole("button").click();
  const content = c.getByText("Opened details");
  await expect(content).toBeVisible();
  const duration = await content.evaluate(
    (el) => getComputedStyle(el.closest("[data-state]")!).animationDuration,
  );
  expect(duration).toBe("0s");
});

test("[DSN-033] edge 58:361: a long company stays one line, the summary wraps, the card is 776x166 without overflow", async ({
  page,
}) => {
  await page.goto("/dev/components#experience-card");
  const c = card(page, "long");
  const box = await c.boundingBox();
  expect(box?.width).toBe(776);
  expect(box?.height).toBeCloseTo(166, 0);
  const company = c.getByText("Acme Consulting", { exact: false });
  expect((await company.boundingBox())!.height).toBeCloseTo(20, 0);
  const summary = c.getByText("Developed B2C", { exact: false });
  expect((await summary.boundingBox())!.height).toBeCloseTo(44, 0);
  expect(await c.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  // Nothing is clamped: all of the summary is visible.
  await expect(c.getByText("real-time features over WebSockets.", { exact: false })).toBeVisible();
});

test("[DSN-033] edge: a company name wider than the header wraps instead of breaking the layout", async ({
  page,
}) => {
  await page.goto("/dev/components#experience-card");
  const c = card(page, "narrow");
  const company = c.getByText("Acme Consulting", { exact: false });
  expect((await company.boundingBox())!.height).toBeGreaterThan(30);
  expect(await c.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
  const toggle = await c.getByRole("button").boundingBox();
  const cardBox = (await c.boundingBox())!;
  expect(toggle!.x + toggle!.width).toBeLessThanOrEqual(cardBox.x + cardBox.width - 20);
});
