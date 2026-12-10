import { expect, test, type Locator, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { devOrigin } from "../support/servers";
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
    await expectMatchesFigma(
      c.locator("[data-slot=project-card-tag]").first(),
      { ...f.tag, width: undefined },
      theme,
    );
    await expectMatchesFigma(
      c.locator("[data-slot=project-card-more]"),
      { ...f.more, width: undefined },
      theme,
    );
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
  // The shown pills and "+N" (the hidden measuring probes of 0474749 are not pills).
  await expect(
    c.locator("[data-slot=project-card-tag], [data-slot=project-card-more]"),
  ).toHaveCount(4);
  await expect(c.locator("[data-slot=project-card-more]")).toContainText("+1");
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
  // The shown pills and "+N" (the hidden measuring probes of 0474749 are not pills).
  await expect(
    c.locator("[data-slot=project-card-tag], [data-slot=project-card-more]"),
  ).toHaveCount(4);
  await expect(c.locator("[data-slot=project-card-more]")).toContainText("+7");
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
      .locator("[data-slot=project-card-tag]")
      .first()
      .evaluate((el) => el.getBoundingClientRect().width),
    c.locator("[data-slot=project-card-more]").evaluate((el) => el.getBoundingClientRect().width),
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

const localSrc = (name: string) =>
  new RegExp(`(/design-system/${name}|/_next/image\\?url=%2Fdesign-system%2F${name})`);

/** Layout box of an element relative to the top-left corner of another, measured in one page task. */
async function offsetIn(inner: Locator, outer: Locator) {
  const handle = await outer.elementHandle();
  return inner.evaluate((el, o) => {
    const i = el.getBoundingClientRect();
    const r = (o as HTMLElement).getBoundingClientRect();
    return { x: i.x - r.x, y: i.y - r.y, width: i.width, height: i.height };
  }, handle);
}

async function loadedSrc(img: Locator) {
  // Scroll the card, never the image: scrolling the image would scroll the overflow-hidden media panel.
  await img.locator("xpath=ancestor::article").scrollIntoViewIfNeeded();
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.currentSrc)).not.toBe("");
  return img.evaluate((el: HTMLImageElement) => el.currentSrc);
}

test("[DSN-037] the screenshot image is the local asset, object-fit cover, filling its 336x196 bordered box at (28, 68)", async ({
  page,
}) => {
  await force(page, "default", light);
  const c = card(page, "default");
  const img = c.locator("[data-slot=screenshot] img");
  expect(await loadedSrc(img)).toMatch(localSrc("project-screenshot\\.png"));
  expect(await img.evaluate((el) => getComputedStyle(el).objectFit)).toBe("cover");
  const box = c.locator("[data-slot=screenshot]");
  // Figma: the picture is `inset-0` inside the 336x196 frame whose 1px border is inside the box.
  expect(await offsetIn(img, box)).toEqual({ x: 1, y: 1, width: 334, height: 194 });
  expect(await offsetIn(box, c.locator("[data-slot=media]"))).toEqual({
    x: 28,
    y: 68,
    width: 336,
    height: 196,
  });
});

test("[DSN-037] the hover wave is the local asset, object-fit cover, exactly the 390x248 media panel", async ({
  page,
}) => {
  await force(page, "hover", light);
  const c = card(page, "hover");
  const img = c.locator("[data-slot=wave]");
  expect(await loadedSrc(img)).toMatch(localSrc("project-wave\\.jpg"));
  expect(await img.evaluate((el) => getComputedStyle(el).objectFit)).toBe("cover");
  expect(await offsetIn(img, c.locator("[data-slot=media]"))).toEqual({
    x: 0,
    y: 0,
    width: 390,
    height: 248,
  });
  expect(await img.evaluate((el) => el.getAttribute("sizes"))).toBe("390px");
});

test("[DSN-037] no image URL on the cards points at Figma or another host", async ({ page }) => {
  await page.goto("/dev/components#project-card");
  const srcs = await page
    .locator('[data-figma^="project-card-"] img')
    .evaluateAll((els) => els.map((el) => (el as HTMLImageElement).src));
  expect(srcs.length).toBeGreaterThan(0);
  for (const src of srcs) expect(new URL(src).origin).toBe(devOrigin);
  expect(srcs.join()).not.toMatch(/figma/i);
});

test("[DSN-037] the 6x6 impact dot is a full-radius accent-500 circle and the pill has no border", async ({
  page,
}) => {
  await page.goto("/dev/components#project-card");
  const c = card(page, "default");
  for (const theme of themes) {
    // accent-500 is the `brand` token (the accent ramp's 500 step).
    await expectMatchesFigma(
      c.locator("[data-slot=dot]"),
      { width: 6, height: 6, radius: 9999, background: "brand" },
      theme,
    );
  }
  const widths = await c
    .locator("[data-slot=impact]")
    .evaluate((el) => getComputedStyle(el).borderTopWidth);
  expect(widths).toBe("0px");
});

test("[DSN-037] the open arrow is 18px and foreground at rest, primary-foreground when hovered", async ({
  page,
}) => {
  for (const [variant, color] of [
    ["default", "foreground"],
    ["hover", "primary-foreground"],
  ] as const) {
    await force(page, variant, light);
    await expectMatchesFigma(
      card(page, variant).locator("[data-slot=open] svg"),
      { width: 18, height: 18, color },
      light,
    );
  }
});

test("[DSN-038] where hover does not exist the wave is not displayed and never requested", async ({
  browser,
}) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 900, height: 900 },
  });
  const page = await context.newPage();
  const requests: string[] = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(`${devOrigin}/dev/components#project-card`);
  await page.waitForLoadState("networkidle");
  const wave = page.locator('[data-figma="project-card-default"] [data-slot=wave]');
  await page.locator('[data-figma="project-card-default"]').scrollIntoViewIfNeeded();
  expect(await wave.evaluate((el) => getComputedStyle(el).display)).toBe("none");
  await page.waitForTimeout(500);
  expect(requests.filter((u) => u.includes("project-wave"))).toEqual([]);
  // Control: the screenshot is requested on the same page.
  expect(requests.some((u) => u.includes("project-screenshot"))).toBe(true);
  await context.close();
});
