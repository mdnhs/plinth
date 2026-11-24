import { expect, test, type Page } from "@playwright/test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { projectCardFigma as f } from "../../src/shared/ui/project-card/project-card.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page, v: string) => page.locator(`[data-figma="project-card-${v}"]`);
const card = (page: Page, v: string) => frame(page, v).locator("article");

async function force(page: Page, variant: string, theme: E2eTheme) {
  await page.goto("/dev/components#project-card");
  await applyTheme(page, theme);
  if (variant === "hover") await card(page, variant).hover({ position: { x: 200, y: 400 } });
  else await page.mouse.move(0, 0);
}

for (const variant of ["default", "hover", "dimmed"] as const) {
  for (const theme of themes) {
    test(`[DSN-037] ${variant} card matches Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await force(page, variant, theme);
      const c = card(page, variant);
      await expectMatchesFigma(c, f[variant], theme);
      await expectMatchesFigma(
        c.locator("[data-slot=media]"),
        variant === "dimmed" ? f.mediaDimmed : f.media,
        theme,
      );
      await expectMatchesFigma(c.locator("[data-slot=screenshot]"), f.screenshot, theme);
      await expectMatchesFigma(
        c.locator("[data-slot=open]"),
        variant === "hover" ? f.openHover : f.open,
        theme,
      );
    });
  }

  test(`[DSN-036] ${variant} matches the Figma baseline outside its text`, async ({ page }) => {
    await force(page, variant, light);
    // Visual-layer allowances measured on this card (docs/testing.md, Task 9 additions): images masked
    // (raster resampling, Figma image-fill filters), pill corners 18 to 21 px, 18px diagonal arrow 15 to 21 px.
    await expectScreenshotMatchesFigma(frame(page, variant), `project-card-${variant}`, {
      maskImages: true,
      cornerCap: 24,
      iconBudget: 16,
      imagePad: 2,
      ...(variant === "hover" ? { maskOutside: card(page, variant) } : {}),
    });
  });
}

test("[DSN-037] text, impact pill and tags match Figma in Light and Dark", async ({ page }) => {
  for (const theme of [light, themes[1]!]) {
    await page.goto("/dev/components#project-card");
    const c = card(page, "default");
    await expectMatchesFigma(c.getByText("FRONTEND LEAD · 2025"), f.meta, theme);
    await expectMatchesFigma(c.locator("h3"), f.title, theme);
    await expectMatchesFigma(c.getByText("Description"), f.description, theme);
    await expectMatchesFigma(c.getByText("B2C + B2B platforms"), f.impactText, theme);
    await expectMatchesFigma(c.locator("li").first(), { ...f.tag, width: undefined }, theme);
    await expectMatchesFigma(c.locator("li").last(), { ...f.more, width: undefined }, theme);
    await expectMatchesFigma(
      c.getByText("B2C + B2B platforms").locator(".."),
      { ...f.impact, width: undefined },
      theme,
    );
  }
});

test("[DSN-036] Default: three tags and +1, the media title, no wave and no hover chrome", async ({
  page,
}) => {
  await force(page, "default", light);
  const c = card(page, "default");
  await expect(c.locator("li")).toHaveCount(4);
  await expect(c.locator("li").last()).toContainText("+1");
  expect(await c.locator("[data-slot=wave]").evaluate((el) => getComputedStyle(el).opacity)).toBe(
    "0",
  );
  const media = await c.locator("[data-slot=media]").boundingBox();
  const shot = await c.locator("[data-slot=screenshot]").boundingBox();
  expect([shot!.x - media!.x, shot!.y - media!.y]).toEqual([28, 68]);
});

test("[DSN-036] Hover shows the wave, lowers the screenshot to y=80, centres the label and fills the arrow", async ({
  page,
}) => {
  await force(page, "hover", light);
  const c = card(page, "hover");
  expect(await c.locator("[data-slot=wave]").evaluate((el) => getComputedStyle(el).opacity)).toBe(
    "1",
  );
  const media = await c.locator("[data-slot=media]").boundingBox();
  const shot = await c.locator("[data-slot=screenshot]").boundingBox();
  expect([shot!.x - media!.x, shot!.y - media!.y, shot!.width]).toEqual([28, 80, 336]);
  expect(
    await c.locator("[data-slot=media-title]").evaluate((el) => getComputedStyle(el).textAlign),
  ).toBe("center");
  // Arrow icon turns primary-foreground on the filled button.
  const [icon, bg] = await c
    .locator("[data-slot=open]")
    .evaluate((el) => [getComputedStyle(el).color, getComputedStyle(el).backgroundColor]);
  expect(icon).not.toBe(bg);
});

test("[DSN-036] Dimmed fades only the media panel, text keeps full contrast", async ({ page }) => {
  await force(page, "dimmed", light);
  const c = card(page, "dimmed");
  expect(await c.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
  expect(await c.locator("[data-slot=media]").evaluate((el) => getComputedStyle(el).opacity)).toBe(
    "0.45",
  );
  expect(await c.locator("h3").evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
});

test("[DSN-038] with href the card is one link named by the title; focus draws the ring", async ({
  page,
}) => {
  await page.goto("/dev/components#project-card");
  const c = card(page, "linked");
  const link = c.getByRole("link", { name: "Project" });
  await page.keyboard.press("Tab");
  await link.focus();
  await expect(link).toBeFocused();
  expect(await c.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/0px 0px 0px 3px/);
  // The link covers the whole card.
  const cb = await c.boundingBox();
  const hit = await page.evaluate(
    ([x, y]) => document.elementFromPoint(x!, y!)?.tagName,
    [cb!.x + cb!.width / 2, cb!.y + cb!.height - 40],
  );
  expect(hit).toBe("A");
});

test("[DSN-038] edge 58:306: a long title is one ellipsised line and many tags collapse into +7", async ({
  page,
}) => {
  await page.goto("/dev/components#project-card");
  const c = card(page, "long");
  const title = c.locator("h3");
  const style = await title.evaluate((el) => ({
    overflow: getComputedStyle(el).overflow,
    textOverflow: getComputedStyle(el).textOverflow,
    whiteSpace: getComputedStyle(el).whiteSpace,
    h: el.getBoundingClientRect().height,
    clipped: el.scrollWidth > el.clientWidth,
  }));
  expect(style).toMatchObject({
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
  });
  expect(style.clipped).toBe(true);
  expect(style.h).toBeLessThan(30);
  await expect(c.locator("li")).toHaveCount(4);
  await expect(c.locator("li").last()).toContainText("+7");
  // The card grows with its text (Figma 484) and nothing spills out sideways.
  const box = await c.boundingBox();
  expect(box!.width).toBe(408);
  expect(box!.height).toBeGreaterThan(450);
  expect(await c.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

test("[DSN-038] edge 58:331: without a screenshot the dashed neutral panel stays", async ({
  page,
}) => {
  await page.goto("/dev/components#project-card");
  const c = card(page, "no-image");
  const panel = c.locator("[data-slot=screenshot]");
  await expect(c.locator("[data-slot=screenshot] img")).toHaveCount(0);
  for (const theme of themes) await expectMatchesFigma(panel, f.screenshotMissing, theme);
  expect(await panel.evaluate((el) => getComputedStyle(el).borderTopStyle)).toBe("dashed");
  expect((await c.boundingBox())!.height).toBeCloseTo(472, 0);
});

test("[DSN-038] the arrow is decorative and the media title is not read twice", async ({
  page,
}) => {
  await page.goto("/dev/components#project-card");
  const c = card(page, "default");
  await expect(c.locator("[data-slot=open]")).toHaveAttribute("aria-hidden", "true");
  await expect(c.locator("[data-slot=media-title]")).toHaveAttribute("aria-hidden", "true");
  await expect(c.getByRole("heading", { name: "Project" })).toHaveCount(1);
});

test("[DSN-037] tag, count and impact widths are Figma's whole-pixel widths rounded down by at most 1px", async ({
  page,
}) => {
  await page.goto("/dev/components#project-card");
  const c = card(page, "default");
  const widths = await Promise.all([
    c
      .locator("li")
      .first()
      .evaluate((el) => el.getBoundingClientRect().width),
    c
      .locator("li")
      .last()
      .evaluate((el) => el.getBoundingClientRect().width),
    c
      .getByText("B2C + B2B platforms")
      .locator("..")
      .evaluate((el) => el.getBoundingClientRect().width),
  ]);
  const figma = [f.tag.width, f.more.width, f.impact.width];
  widths.forEach((w, i) => {
    expect(w).toBeGreaterThan(figma[i]! - 1);
    expect(w).toBeLessThanOrEqual(figma[i]!);
  });
});
