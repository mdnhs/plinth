import { expect, test, type Locator, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { devOrigin } from "../support/servers";
import { applyTheme, type E2eTheme } from "../support/theme";
import { blogPostRowFigma as f } from "../../src/shared/ui/blog-post-row/blog-post-row.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const frame = (page: Page, v: string) => page.locator(`[data-figma="blog-post-row-${v}"]`);
const row = (page: Page, v: string) => frame(page, v).getByRole("link");

async function force(page: Page, variant: string, theme: E2eTheme) {
  await page.goto("/dev/components#blog-post-row");
  await applyTheme(page, theme);
  if (variant === "hover") await row(page, variant).hover({ position: { x: 100, y: 57 } });
  else await page.mouse.move(0, 0);
}

/** The row's border-bottom is 1px `border` and no other side has a border. */
async function expectBottomBorderOnly(r: Locator) {
  const b = await r.evaluate((el) => {
    const s = getComputedStyle(el);
    const probe = document.createElement("i");
    probe.style.borderTop = "1px solid var(--border)";
    document.body.append(probe);
    const token = getComputedStyle(probe).borderTopColor;
    probe.remove();
    return {
      widths: [s.borderTopWidth, s.borderRightWidth, s.borderBottomWidth, s.borderLeftWidth],
      color: s.borderBottomColor,
      token,
    };
  });
  expect(b.widths).toEqual(["0px", "0px", "1px", "0px"]);
  expect(b.color).toBe(b.token);
}

for (const variant of ["default", "hover"] as const) {
  for (const theme of themes) {
    test(`[DSN-040] ${variant} row and parts match Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await force(page, variant, theme);
      const r = row(page, variant);
      await expectMatchesFigma(r, f[variant], theme);
      await expectBottomBorderOnly(r);
      await expectMatchesFigma(r.getByText("min read", { exact: false }), f.meta, theme);
      await expectMatchesFigma(r.getByRole("heading"), f.title, theme);
      await expectMatchesFigma(r.getByText("Excerpt"), f.excerpt, theme);
    });
  }

  test(`[DSN-039] ${variant} matches the Figma baseline outside its text`, async ({ page }) => {
    await force(page, variant, light);
    await expectScreenshotMatchesFigma(frame(page, variant), `blog-post-row-${variant}`, {
      maskImages: true,
      imagePad: variant === "hover" ? 40 : 0,
    });
  });
}

test("[DSN-040] the thumbnail is hidden at rest and lifted rotated 3deg on hover with Figma's box", async ({
  page,
}) => {
  await force(page, "default", light);
  const thumb = row(page, "default").locator("[data-slot=thumbnail]");
  expect(await thumb.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
  await force(page, "hover", light);
  const t = row(page, "hover").locator("[data-slot=thumbnail]");
  const s = await t.evaluate((el) => {
    const c = getComputedStyle(el);
    return {
      opacity: c.opacity,
      w: (el as HTMLElement).offsetWidth,
      h: (el as HTMLElement).offsetHeight,
      radius: c.borderTopLeftRadius,
      border: c.borderTopWidth,
      shadow: c.boxShadow,
      rotate: c.rotate,
    };
  });
  expect(s).toMatchObject({ opacity: "1", w: 208, h: 139, radius: "14px", border: "1px" });
  expect(s.shadow).toContain("0px 24px 48px -12px");
  expect(s.border).toBe(`${f.thumbnail.border.width}px`);
  expect(s.rotate).toBe("3deg");
  const r = (await row(page, "hover").boundingBox())!;
  const tb = (await t.boundingBox())!;
  // Figma: 214.99 x 149.7 rotated box, right edge 64.29px from the row's right edge.
  expect(tb.width).toBeCloseTo(214.99, 0);
  expect(tb.height).toBeCloseTo(149.7, 0);
  expect(r.x + r.width - (tb.x + tb.width)).toBeCloseTo(64.29, 0);
  // The rotated element's bounding box is not its layout box, so radius, border and shadow are asserted above.
});

test("[DSN-040] hover underlines the title and reserves 228px at the right of the text stack", async ({
  page,
}) => {
  await force(page, "default", light);
  const title = row(page, "default").getByRole("heading");
  expect(await title.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe("none");
  await force(page, "hover", light);
  const t = row(page, "hover").getByRole("heading");
  expect(await t.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe("underline");
  const stack = row(page, "hover").locator("> div").first();
  expect(await stack.evaluate((el) => getComputedStyle(el).paddingRight)).toBe("228px");
});

test("[DSN-041] the whole row is one link, keyboard focus draws the ring, the arrow is decorative", async ({
  page,
}) => {
  await page.goto("/dev/components#blog-post-row");
  const r = row(page, "plain");
  await expect(r).toHaveAttribute("href", "/dev/components#blog-post-row");
  await page.keyboard.press("Tab");
  await r.focus();
  await expect(r).toBeFocused();
  expect(await r.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(/0px 0px 0px 3px/);
  await expect(r.locator("svg")).toHaveAttribute("aria-hidden", "true");
  await expect(r.getByRole("heading")).toHaveText("Post without a thumbnail");
  await expect(r.locator("[data-slot=thumbnail]")).toHaveCount(0);
});

test("[DSN-041] touch devices show no thumbnail preview", async ({ browser }) => {
  const context = await browser.newContext({
    hasTouch: true,
    isMobile: true,
    viewport: { width: 900, height: 900 },
  });
  const page = await context.newPage();
  await page.goto(`${devOrigin}/dev/components#blog-post-row`);
  const hidden = await page
    .locator('[data-figma="blog-post-row-default"] [data-slot=thumbnail]')
    .evaluate((el) => getComputedStyle(el).display);
  expect(hidden).toBe("none");
  await context.close();
});

test("[DSN-039] edge 58:394: a long title and excerpt stay on one line each, the row keeps its height", async ({
  page,
}) => {
  await page.goto("/dev/components#blog-post-row");
  const r = row(page, "long");
  const box = (await r.boundingBox())!;
  expect(box.width).toBe(832);
  expect(box.height).toBeCloseTo(115, 0);
  const title = await r.getByRole("heading").evaluate((n) => ({
    overflow: getComputedStyle(n).overflow,
    textOverflow: getComputedStyle(n).textOverflow,
    whiteSpace: getComputedStyle(n).whiteSpace,
    clipped: n.scrollWidth > n.clientWidth,
    height: n.getBoundingClientRect().height,
  }));
  expect(title).toEqual({
    overflow: "hidden",
    textOverflow: "ellipsis",
    whiteSpace: "nowrap",
    clipped: true,
    height: 24,
  });
  // The excerpt is clamped the same way (it only shows an ellipsis when it is wider than the row).
  const excerpt = r.getByText("Excerpts are clamped", { exact: false });
  expect(
    await excerpt.evaluate((n) => [
      getComputedStyle(n).whiteSpace,
      n.getBoundingClientRect().height,
    ]),
  ).toEqual(["nowrap", 22]);
  expect(await r.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
});

for (const [variant, color] of [
  ["default", "muted-foreground"],
  ["hover", "foreground"],
] as const) {
  test(`[DSN-040] ${variant}: the 20px arrow is ${color} at Figma's right inset`, async ({
    page,
  }) => {
    await force(page, variant, light);
    const r = row(page, variant);
    const svg = r.locator("> svg");
    // Hover is lost when the theme reloads the page, so Dark and violet are checked at rest only.
    for (const theme of variant === "hover" ? [light] : themes)
      await expectMatchesFigma(svg, { width: 20, height: 20, color }, theme);
    const [a, b] = await Promise.all([svg.boundingBox(), r.boundingBox()]);
    // Figma: arrow x 810..830 at rest; hover has 12px side padding.
    expect(b!.x + b!.width - (a!.x + a!.width)).toBe(variant === "hover" ? 12 : 0);
    const stroke = await svg
      .locator("path")
      .first()
      .evaluate((el) => getComputedStyle(el).stroke);
    expect(stroke).toBe(await svg.evaluate((el) => getComputedStyle(el).color));
  });
}

test("[DSN-040] the thumbnail image is the local asset, object-fit cover, filling its 208x139 bordered box", async ({
  page,
}) => {
  await force(page, "hover", light);
  const thumb = row(page, "hover").locator("[data-slot=thumbnail]");
  const img = thumb.locator("img");
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.currentSrc)).not.toBe("");
  const src = await img.evaluate((el: HTMLImageElement) => el.currentSrc);
  expect(src).toMatch(
    /(\/design-system\/blog-thumbnail\.png|\/_next\/image\?url=%2Fdesign-system%2Fblog-thumbnail\.png)/,
  );
  expect(new URL(src).origin).toBe(devOrigin);
  expect(await img.evaluate((el) => getComputedStyle(el).objectFit)).toBe("cover");
  // Layout size (the thumbnail is rotated, so bounding boxes are not used): 1px border, inset-0 picture.
  const sizes = await img.evaluate((el: HTMLImageElement) => [
    el.offsetWidth,
    el.offsetHeight,
    el.offsetLeft,
    el.offsetTop,
    (el.parentElement as HTMLElement).offsetWidth,
    (el.parentElement as HTMLElement).offsetHeight,
  ]);
  expect(sizes).toEqual([206, 137, 0, 0, 208, 139]);
});

for (const theme of themes) {
  test(`[BLG-062] the stacked 390 row 65:2238 matches Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#blog-post-row");
    const r = row(page, "stacked");
    await expectMatchesFigma(r, f.stacked, theme);
    await expectBottomBorderOnly(r);
    await expectMatchesFigma(r.getByRole("heading"), f.stackedTitle, theme);
    await expectMatchesFigma(
      r.getByText("Tokens, variants", { exact: false }),
      f.stackedExcerpt,
      theme,
    );
  });
}

test("[BLG-062] the stacked row matches the Figma baseline outside its text", async ({ page }) => {
  await force(page, "stacked", light);
  // Chrome's line clamp ends the excerpt after the last whole word ("as it…"), Figma mid-word ("as it grow…"):
  // the excerpt box is masked like its text; its box and clamp are asserted by the strict layer and below.
  await expectScreenshotMatchesFigma(frame(page, "stacked"), "blog-post-row-stacked", {
    maskImages: true,
    maskElements: [row(page, "stacked").getByText("Tokens, variants", { exact: false })],
  });
});

test("[BLG-062] stacked: title and excerpt clamp at two lines with an ellipsis, the arrow centred", async ({
  page,
}) => {
  await page.goto("/dev/components#blog-post-row");
  const r = row(page, "stacked");
  for (const el of [r.getByRole("heading"), r.getByText("Tokens, variants", { exact: false })]) {
    const s = await el.evaluate((n) => ({
      clamp: getComputedStyle(n).webkitLineClamp,
      overflow: getComputedStyle(n).overflow,
      clipped: n.scrollHeight > n.clientHeight,
    }));
    expect(s.clamp).toBe("2");
    expect(s.overflow).toBe("hidden");
    // The drawn excerpt is longer than two lines at 306 wide (Figma ends it with "grow…").
    if ((await el.evaluate((n) => n.tagName)) === "P") expect(s.clipped).toBe(true);
  }
  const [a, b] = await Promise.all([r.locator("> svg").boundingBox(), r.boundingBox()]);
  expect(a!.y + a!.height / 2).toBeCloseTo(b!.y + (b!.height - 1) / 2, 0);
  expect(b!.x + b!.width - (a!.x + a!.width)).toBeCloseTo(0, 0);
});

test("[BLG-062] stacked: hover shows no thumbnail and keeps the text full width", async ({
  page,
}) => {
  await force(page, "stacked", light);
  const r = row(page, "stacked");
  await r.hover({ position: { x: 100, y: 80 } });
  await expect(r.locator("[data-slot=thumbnail]")).toHaveCount(0);
  const stack = r.locator("> div").first();
  expect(await stack.evaluate((el) => getComputedStyle(el).paddingRight)).toBe("0px");
});
