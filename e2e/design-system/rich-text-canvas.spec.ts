import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma, snapToPixelGrid } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { richTextEditorFigma as fe } from "../../src/shared/ui/rich-text-editor/rich-text-editor.figma";

// The canvas variant of the shared editor (OD-191) in the gallery: floating toolbar 98:3506, the "+" and hint
// of 98:3522 on the empty line, the drawn paragraph of 98:3519.
const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const MOD = process.platform === "darwin" ? "Meta" : "Control";

const frame = (page: Page) => page.locator('[data-figma="rich-text-canvas"]');
const doc = (page: Page) => frame(page).locator('[data-slot="rich-text-document"]');
const toolbar = (page: Page) => frame(page).getByRole("toolbar", { name: "Formatting" });
const floatTool = (page: Page, name: string) =>
  toolbar(page).getByRole("button", { name, exact: true });
const hint = (page: Page) => frame(page).locator('[data-slot="rich-text-slash-hint"]');

async function open(page: Page, theme: E2eTheme = light) {
  await page.goto("/dev/components#rich-text-editor");
  await applyTheme(page, theme);
  await expect(doc(page)).toBeVisible();
}

/** The drawn toolbar state: the first word selected with Bold on (B pressed, as in the node). */
async function drawnSelection(page: Page) {
  const first = doc(page).locator("p").first();
  await first.click({ position: { x: 1, y: 14 } });
  await page.keyboard.press("Home");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowRight");
  await page.keyboard.press(`${MOD}+b`);
  await expect(floatTool(page, "Bold")).toHaveAttribute("aria-pressed", "true");
  // No tool is hovered in the node.
  await page.mouse.move(0, 0);
}

/** The caret on the empty line under the drawn paragraph. */
async function emptyLine(page: Page) {
  await doc(page).locator("p").last().click();
  await expect(hint(page)).toBeVisible();
}

for (const theme of themes) {
  test(`[BLG-038] the floating toolbar matches Figma 98:3506 in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await open(page, theme);
    await drawnSelection(page);
    await expectMatchesFigma(toolbar(page), fe.floatingToolbar, theme);
    await expectMatchesFigma(floatTool(page, "Heading"), fe.floatH2, theme);
    await expectMatchesFigma(floatTool(page, "Bold"), fe.floatBoldPressed, theme);
    await expectMatchesFigma(floatTool(page, "Italic"), fe.floatItalic, theme);
    await expectMatchesFigma(floatTool(page, "Link"), fe.floatLink, theme);
    await expectMatchesFigma(floatTool(page, "Code"), fe.floatCode, theme);
    await expectMatchesFigma(floatTool(page, "Quote"), fe.floatQuote, theme);
    // Pressed B: 15% `primary-foreground` (Tailwind mixes in oklab) over the toolbar (the node's rgba(255,255,255,0.15) in Light).
    const fill = await floatTool(page, "Bold").evaluate((el) => {
      const probe = document.createElement("i");
      probe.style.backgroundColor =
        "color-mix(in oklab, var(--primary-foreground) 15%, transparent)";
      document.body.append(probe);
      const expected = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return [getComputedStyle(el).backgroundColor, expected];
    });
    expect(fill[0]).toBe(fill[1]);
  });

  test(`[BLG-038] the empty-line "+" and hint match Figma 98:3522 in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await open(page, theme);
    await emptyLine(page);
    await expectMatchesFigma(hint(page), fe.slashHint, theme);
    await expectMatchesFigma(
      frame(page).getByRole("button", { name: "Insert block" }),
      fe.slashPlus,
      theme,
    );
    await expectMatchesFigma(
      hint(page).getByText("Type “/” for headings", { exact: false }),
      fe.slashHintText,
      theme,
    );
    await expectMatchesFigma(doc(page).locator("p").first(), fe.canvasParagraph, theme);
  });
}

test("[BLG-038] the floating toolbar matches the Figma baseline outside its text", async ({
  page,
}) => {
  await open(page);
  await drawnSelection(page);
  // "H2" is CSS generated text (accessible name "Heading"), which the text mask cannot reach: masked like text.
  await expectScreenshotMatchesFigma(toolbar(page), "rich-text-floating-toolbar", {
    maskElements: [toolbar(page).locator('[data-slot="rich-text-float-h2"]')],
  });
});

test("[BLG-038] the empty-line hint matches the Figma baseline outside its text", async ({
  page,
}) => {
  await open(page);
  await emptyLine(page);
  // The row is absolute (laid over the empty line), which the helper does not snap: snap its in-flow frame,
  // the row sits at whole-pixel offsets inside it.
  const restore = await snapToPixelGrid(frame(page));
  // The 14px plus-sign strokes sit on the half-pixel grid of the 24px box: measured 27 differing pixels
  // outside the corners, so iconBudget 20 (8 + 20 = 28); with the icon hidden 35 differ and the test fails.
  await expectScreenshotMatchesFigma(hint(page), "rich-text-slash-hint", { iconBudget: 20 });
  await restore();
});

test("[BLG-038] the floating toolbar shows over a selection only and is reached with Alt+F10", async ({
  page,
}) => {
  await open(page);
  await doc(page)
    .locator("p")
    .first()
    .click({ position: { x: 1, y: 14 } });
  await expect(toolbar(page)).toHaveCount(0);
  await page.keyboard.press("Home");
  await page.keyboard.press("Shift+ArrowRight");
  await expect(toolbar(page)).toBeVisible();
  await page.keyboard.press("Alt+F10");
  await expect(floatTool(page, "Heading")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(floatTool(page, "Bold")).toBeFocused();
  await page.keyboard.press("Escape");
  await expect(doc(page)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(toolbar(page)).toHaveCount(0);
});

test('[BLG-038] "/" on the empty line opens the block menu; a choice makes the block', async ({
  page,
}) => {
  await open(page);
  await emptyLine(page);
  await page.keyboard.press("/");
  // Scoped: the gallery's Dropdown Menu entry keeps its own menu open.
  const menu = page.getByRole("menu").filter({ hasText: "Subheading" });
  await expect(menu).toBeVisible();
  await expect(menu.getByRole("menuitem")).toHaveText([
    "Heading",
    "Subheading",
    "Bullet list",
    "Numbered list",
    "Quote",
    "Code block",
    "Image",
  ]);
  // Escape closes the menu and types the "/" after all (a line may start with one).
  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect(doc(page)).toBeFocused();
  await expect(doc(page).locator("p").last()).toHaveText("/");
  await page.keyboard.press("Backspace");
  await expect(hint(page)).toBeVisible();
  await page.keyboard.press("/");
  await page.getByRole("menuitem", { name: "Code block" }).click();
  await expect(doc(page).locator("pre")).toHaveCount(1);
  await expect(doc(page)).toBeFocused();
});

test("[BLG-085] the canvas with its hint and toolbar has no axe violations", async ({ page }) => {
  await open(page);
  await drawnSelection(page);
  const { violations } = await new AxeBuilder({ page })
    .include('[data-figma="rich-text-canvas"]')
    .analyze();
  expect(violations).toEqual([]);
});

/** Selects the first word, opens Link (toolbar click or Mod-K), applies a URL; the toolbar stays meanwhile. */
async function linkFirstWord(page: Page, open: () => Promise<void>, href: string) {
  const first = doc(page).locator("p").first();
  await first.click({ position: { x: 1, y: 14 } });
  await page.keyboard.press("Home");
  for (let i = 0; i < 4; i++) await page.keyboard.press("Shift+ArrowRight");
  await expect(toolbar(page)).toBeVisible();
  await open();
  const dialog = page.getByRole("dialog", { name: "Link" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("textbox", { name: "Link URL" }).fill(href);
  await expect(toolbar(page)).toBeVisible();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(first.locator("a").first()).toHaveAttribute("href", href);
  await expect(first.locator("a").first()).toHaveText("When");
}

test("[BLG-038] the toolbar's Link tool keeps its popover open over the selection and applies the link", async ({
  page,
}) => {
  await open(page);
  await linkFirstWord(page, () => floatTool(page, "Link").click(), "https://example.com/a");
});

test("[BLG-038] Mod-K on a selection opens the Link popover and applies the link", async ({
  page,
}) => {
  await open(page);
  await linkFirstWord(page, () => page.keyboard.press(`${MOD}+k`), "/blog/other-post");
});

test("[BLG-038] Mod-K with only a caret is left to the page (⌘K search); no link popover", async ({
  page,
}) => {
  await open(page);
  await doc(page)
    .locator("p")
    .first()
    .click({ position: { x: 1, y: 14 } });
  await expect(toolbar(page)).toHaveCount(0);
  await page.evaluate(() => {
    (window as unknown as { pageK: number }).pageK = 0;
    window.addEventListener("keydown", (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k")
        (window as unknown as { pageK: number }).pageK++;
    });
  });
  await page.keyboard.press(`${MOD}+k`);
  expect(await page.evaluate(() => (window as unknown as { pageK: number }).pageK)).toBe(1);
  await expect(page.getByRole("dialog", { name: "Link" })).toHaveCount(0);
});
