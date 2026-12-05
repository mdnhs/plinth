import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { galleryItemFigma as g } from "../../src/features/experience/components/admin/experience-admin.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page, state: string) =>
  page.locator(`[data-figma="experience-gallery-item-${state}"]`);
const tile = (page: Page, state: string) =>
  frame(page, state).locator('[data-slot="gallery-item"]');

async function open(page: Page) {
  await page.goto("/dev/components#experience-gallery-item");
  await expect(frame(page, "default")).toBeVisible();
}

/** The accent-500 / accent-950 pair is not a semantic token, so the strict layer reads it from the CSS variables. */
async function accentPair(page: Page) {
  return page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const probe = document.createElement("span");
    document.body.append(probe);
    const resolve = (v: string) => {
      probe.style.color = s.getPropertyValue(v);
      return getComputedStyle(probe).color;
    };
    const out = { a500: resolve("--accent-500"), a950: resolve("--accent-950") };
    probe.remove();
    return out;
  });
}

test("[EXP-037] Default and Hover tiles match Figma 152:6406 / 152:6584 (strict Light/Dark/violet)", async ({
  page,
}) => {
  await open(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    const t = tile(page, "default");
    await expectMatchesFigma(t, g.item, theme);
    await expectMatchesFigma(t.locator('[data-slot="gallery-item-thumb"]'), g.thumb, theme);
    await expectMatchesFigma(t.locator('[data-slot="gallery-item-caption"]'), g.caption, theme);
    await expectMatchesFigma(
      t.locator('[data-slot="gallery-item-badges"] > span').first(),
      g.order,
      theme,
    );
    await tile(page, "hover").hover();
    await expectMatchesFigma(
      tile(page, "hover").getByRole("button", { name: "Replace photo 2" }),
      g.tileButton,
      theme,
    );
    await expectMatchesFigma(
      tile(page, "hover").getByRole("button", { name: "Reorder photo 2" }),
      g.tileButton,
      theme,
    );
    await expect(tile(page, "hover").getByRole("button", { name: "Delete photo 2" })).toBeVisible();
    await page.mouse.move(0, 0);
  }
});

test("[EXP-037] Default tile matches the Figma baseline outside text and the photo", async ({
  page,
}) => {
  await open(page);
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(frame(page, "default"), "experience-gallery-item-default", {
    maskImages: true,
  });
});

test("[EXP-037] Hover tile matches the Figma baseline outside text and the photo", async ({
  page,
}) => {
  await open(page);
  await applyTheme(page, light);
  await tile(page, "hover").hover();
  await expectScreenshotMatchesFigma(frame(page, "hover"), "experience-gallery-item-hover", {
    maskImages: true,
    iconBudget: 20,
  });
});

test("[EXP-037] Dragging tile: accent ring and handle, lifted and tilted (strict, visual)", async ({
  page,
}) => {
  await open(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    const t = tile(page, "dragging");
    const { a500, a950 } = await accentPair(page);
    const thumb = await t.locator('[data-slot="gallery-item-thumb"]').evaluate((el) => {
      const s = getComputedStyle(el);
      return { width: s.borderTopWidth, color: s.borderTopColor, radius: s.borderTopLeftRadius };
    });
    expect(thumb).toEqual({ width: "2px", color: a500, radius: "10px" });
    const handle = await t.getByRole("button", { name: "Reorder photo 2" }).evaluate((el) => {
      const s = getComputedStyle(el);
      return { bg: s.backgroundColor, color: s.color, w: el.getBoundingClientRect().width };
    });
    expect([handle.bg, handle.color]).toEqual([a500, a950]);
    expect(await t.evaluate((el) => getComputedStyle(el).rotate)).toBe("2deg");
  }
  await applyTheme(page, light);
  // Figma's Shadow/lg has a -12 spread that a drop-shadow filter cannot express, so the shadow bleed outside the
  // tilted tile is masked; ring, handle, tilt and offsets are strict above.
  await expectScreenshotMatchesFigma(frame(page, "dragging"), "experience-gallery-item-dragging", {
    maskImages: true,
    maskOutside: tile(page, "dragging"),
    // Measured 125 outside the corners at the 2° tilt: anti-aliasing along the four rotated edges of the thumb ring
    // and the caption box (about 800 edge pixels), plus the 16px handle icon. Mutations: no tilt, or the 1px `border`
    // instead of the 2px accent ring, fail by far more (see the report).
    iconBudget: 118,
  });
});

test("[EXP-037] Uploading tile matches Figma 152:6630 (strict, visual)", async ({ page }) => {
  await open(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    const t = frame(page, "uploading").locator('[data-slot="gallery-item"]');
    await expectMatchesFigma(
      t.locator('[data-slot="gallery-item-caption"]'),
      g.captionMuted,
      theme,
    );
    await expect(t).toContainText("Uploading · 64%");
  }
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(frame(page, "uploading"), "experience-gallery-item-uploading");
});

test("[EXP-037] Error tile matches Figma 152:6644 (strict, visual)", async ({ page }) => {
  await open(page);
  for (const theme of themes) {
    await applyTheme(page, theme);
    const t = frame(page, "error").locator('[data-slot="gallery-item"]');
    await expectMatchesFigma(t.locator('[data-slot="gallery-item-thumb"]'), g.errorThumb, theme);
    await expectMatchesFigma(
      t.locator('[data-slot="gallery-item-caption"]'),
      g.captionMuted,
      theme,
    );
  }
  await applyTheme(page, light);
  // Measured 53 outside the corners: the 20px alert and 14px refresh sit on half pixels (y 36.5 / 88.5) in Figma and
  // Chrome alike but are anti-aliased differently (8 + 2 x 23 = 54). Mutation: search-01 for alert-circle fails.
  await expectScreenshotMatchesFigma(frame(page, "error"), "experience-gallery-item-error", {
    iconBudget: 23,
  });
});
