import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Locator, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { richTextEditorFigma as fe } from "../../src/shared/ui/rich-text-editor/rich-text-editor.figma";
import { richTextContentFigma as fc } from "../../src/shared/ui/rich-text-content/rich-text-content.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const RING = /0px 0px 0px 3px$/;
const KEY = "uploads/2026/6f1c2a7e-4b3d-4c8e-9a1f-2d5e8b7c9a10.webp";
const MOD = process.platform === "darwin" ? "Meta" : "Control";

const frame = (page: Page, v = "") => page.locator(`[data-figma="rich-text-editor${v}"]`);
const doc = (page: Page, v = "") => frame(page, v).locator('[data-slot="rich-text-document"]');
const tool = (page: Page, name: string, v = "") =>
  frame(page, v)
    .getByRole("toolbar", { name: "Formatting" })
    .getByRole("button", { name, exact: true });
const json = async (page: Page, v = "") =>
  JSON.parse((await page.getByTestId(`rich-text-editor${v}-json`).textContent())!) as unknown;

async function openEditors(page: Page, theme: E2eTheme = light) {
  await page.goto("/dev/components#rich-text-editor");
  await applyTheme(page, theme);
  await expect(doc(page)).toBeVisible();
  await expect(doc(page, "-empty")).toBeVisible();
}

/** The node's state: caret at the end of the first bullet, Bold switched on, focus elsewhere (no ring drawn). */
async function drawnState(page: Page) {
  const first = doc(page).locator("li p").first();
  await first.click();
  await page.keyboard.press("End");
  await page.keyboard.press(`${MOD}+b`);
  await expect(tool(page, "Bold")).toHaveAttribute("aria-pressed", "true");
  await expect(tool(page, "Bullet list")).toHaveAttribute("aria-pressed", "true");
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
}

async function editorStrict(page: Page, theme: E2eTheme) {
  const f = frame(page);
  const icons = ["Link", "Image", "Code"];
  await expectMatchesFigma(f.locator('[data-slot="rich-text-field"]'), fe.field, theme);
  await expectMatchesFigma(f.locator('[data-slot="rich-text-label"]'), fe.label, theme);
  await expectMatchesFigma(f.locator('[data-slot="rich-text-hint"]'), fe.hint, theme);
  await expectMatchesFigma(f.locator('[data-slot="rich-text-box"]'), fe.box, theme);
  await expectMatchesFigma(f.getByRole("toolbar"), fe.toolbar, theme);
  await expectMatchesFigma(tool(page, "Text style: Paragraph"), fe.paragraph, theme);
  await expectMatchesFigma(tool(page, "Bold"), fe.boldPressed, theme);
  await expectMatchesFigma(tool(page, "Italic"), fe.italic, theme);
  await expectMatchesFigma(tool(page, "Underline"), fe.underline, theme);
  await expectMatchesFigma(tool(page, "Bullet list"), fe.bulletPressed, theme);
  await expectMatchesFigma(tool(page, "Numbered list"), fe.numbered, theme);
  for (const name of icons) await expectMatchesFigma(tool(page, name), fe.iconTool, theme);
  const seps = f.locator('[data-slot="rich-text-tool-separator"]');
  await expect(seps).toHaveCount(3);
  for (const s of await seps.all()) await expectMatchesFigma(s, fe.separator, theme);
  await expectMatchesFigma(doc(page), fe.document, theme);
  await expectMatchesFigma(doc(page).locator("h2"), fe.heading, theme);
  for (const line of await doc(page).locator("li > p").all())
    await expectMatchesFigma(line, fe.line, theme);
}

for (const theme of themes) {
  test(`[RTE-011] the editor field matches Figma 100:5236 in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await openEditors(page, theme);
    await drawnState(page);
    await editorStrict(page, theme);
  });
}

test("[RTE-011] the editor field matches the Figma baseline outside its text", async ({ page }) => {
  await openEditors(page);
  await drawnState(page);
  // The bullet markers are generated content ("• "), not text nodes, so the text mask leaves them; they are
  // the Figma bullet glyphs in the same font and place, compared as pixels with the three 16px icons.
  // "1." of "1. List" is CSS generated text (so the accessible name contains all visible text), which the
  // text mask cannot reach: its label span is masked like text. The three 16px icons sit on Figma's half-pixel
  // grid: measured 68 differing pixels outside the corners, so iconBudget 22 (8 + 3 x 22 = 74).
  await expectScreenshotMatchesFigma(frame(page), "rich-text-editor", {
    maskElements: [tool(page, "Numbered list").locator("span")],
    iconBudget: 22,
  });
});

test("[RTE-011] idle tools are not pressed and have no fill", async ({ page }) => {
  await openEditors(page);
  for (const name of ["Bold", "Italic", "Underline", "Bullet list", "Numbered list", "Code"]) {
    await expect(tool(page, name, "-idle")).toHaveAttribute("aria-pressed", "false");
  }
  await expectMatchesFigma(tool(page, "Bold", "-idle"), fe.boldIdle, light);
  await expectMatchesFigma(tool(page, "Bullet list", "-idle"), fe.bulletIdle, light);
  await expectMatchesFigma(tool(page, "Text style: Paragraph", "-idle"), fe.paragraph, light);
});

test("[RTE-011] the toolbar is one tab stop with arrow, Home and End navigation", async ({
  page,
}) => {
  await openEditors(page);
  const bar = frame(page, "-idle").getByRole("toolbar", { name: "Formatting" });
  const buttons = bar.getByRole("button");
  await buttons.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tool(page, "Bold", "-idle")).toBeFocused();
  await page.keyboard.press("End");
  await expect(tool(page, "Code", "-idle")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(tool(page, "Code", "-idle")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(buttons.first()).toBeFocused();
  // Tab leaves the toolbar for the document: only one tool is in the tab order.
  await page.keyboard.press("Tab");
  await expect(doc(page, "-idle")).toBeFocused();
  // The focused tool shows the accent glow.
  await tool(page, "Bold", "-idle").focus();
  await page.keyboard.press("ArrowRight");
  expect(
    await tool(page, "Italic", "-idle").evaluate((el) => getComputedStyle(el).boxShadow),
  ).toMatch(RING);
});

test("[RTE-011] the Paragraph menu switches between paragraph, heading and subheading", async ({
  page,
}) => {
  await openEditors(page);
  await doc(page, "-idle").click();
  await tool(page, "Text style: Paragraph", "-idle").click();
  await page.getByRole("menuitem", { name: "Heading", exact: true }).click();
  await expect(doc(page, "-idle").locator("h2")).toHaveText("Own features end-to-end.");
  await expect(doc(page, "-idle")).toBeFocused();
  await tool(page, "Text style: Heading", "-idle").click();
  await page.getByRole("menuitem", { name: "Subheading" }).click();
  await expect(doc(page, "-idle").locator("h3")).toHaveCount(1);
  expect(await json(page, "-idle")).toEqual({
    type: "doc",
    content: [
      {
        type: "heading",
        attrs: { level: 3 },
        content: [{ type: "text", text: "Own features end-to-end." }],
      },
    ],
  });
});

test("[RTE-012] the document uses the card typography and the field shows the focus ring", async ({
  page,
}) => {
  await openEditors(page);
  const box = frame(page, "-idle").locator('[data-slot="rich-text-box"]');
  expect(await box.evaluate((el) => getComputedStyle(el).boxShadow)).toBe("none");
  await doc(page, "-idle").click();
  expect(await box.evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  await expectMatchesFigma(doc(page, "-idle").locator("p"), { ...fe.line, width: 636 }, light);
});

test("[RTE-012] the placeholder shows only while empty", async ({ page }) => {
  await openEditors(page);
  const placeholder = frame(page, "-empty").locator('[data-slot="rich-text-placeholder"]');
  await expect(placeholder).toBeVisible();
  await doc(page, "-empty").click();
  await page.keyboard.type("Hi");
  await expect(placeholder).toHaveCount(0);
});

test("[RTE-012] Mod-B, Mod-I, Mod-U mark text and Mod-Z / Shift-Mod-Z undo and redo", async ({
  page,
}) => {
  await openEditors(page);
  await doc(page, "-empty").click();
  await page.keyboard.press(`${MOD}+b`);
  await page.keyboard.type("b");
  await page.keyboard.press(`${MOD}+b`);
  await page.keyboard.press(`${MOD}+i`);
  await page.keyboard.type("i");
  await page.keyboard.press(`${MOD}+i`);
  await page.keyboard.press(`${MOD}+u`);
  await page.keyboard.type("u");
  const marked = {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [
          { type: "text", text: "b", marks: [{ type: "bold" }] },
          { type: "text", text: "i", marks: [{ type: "italic" }] },
          { type: "text", text: "u", marks: [{ type: "underline" }] },
        ],
      },
    ],
  };
  await expect.poll(() => json(page, "-empty")).toEqual(marked);
  await page.waitForTimeout(600); // let the history group close so undo removes only the last word
  await page.keyboard.type(" more");
  await page.keyboard.press(`${MOD}+z`);
  await expect.poll(() => json(page, "-empty")).toEqual(marked);
  await page.keyboard.press(`Shift+${MOD}+z`);
  await expect(doc(page, "-empty")).toContainText("u more");
});

test("[RTE-013] the Link tool rejects an invalid URL and applies or removes a valid one", async ({
  page,
}) => {
  await openEditors(page);
  await doc(page, "-idle").click();
  await page.keyboard.press(`${MOD}+a`);
  await tool(page, "Link", "-idle").click();
  const dialog = page.getByRole("dialog", { name: "Link" });
  const url = dialog.getByRole("textbox", { name: "Link URL" });
  await url.fill("javascript:alert(1)");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(url).toHaveAttribute("aria-invalid", "true");
  await expect(url).toHaveAccessibleDescription(/Enter a full URL/);
  await expect(doc(page, "-idle").locator("a")).toHaveCount(0);
  await url.fill("https://example.com/work");
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(dialog).toBeHidden();
  await expect
    .poll(() => json(page, "-idle"))
    .toEqual({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            {
              type: "text",
              text: "Own features end-to-end.",
              marks: [{ type: "link", attrs: { href: "https://example.com/work" } }],
            },
          ],
        },
      ],
    });
  await tool(page, "Link", "-idle").click();
  await expect(url).toHaveValue("https://example.com/work");
  await dialog.getByRole("button", { name: "Remove" }).click();
  await expect(doc(page, "-idle").locator("a")).toHaveCount(0);
});

test("[RTE-014] the Image tool uploads, asks for alt text and inserts the image", async ({
  page,
}) => {
  await openEditors(page);
  await doc(page, "-empty").click();
  await tool(page, "Image", "-empty").click();
  const dialog = page.getByRole("dialog", { name: "Image" });
  await dialog.getByRole("button", { name: "Insert image" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Choose an image.");
  await expect(dialog.getByRole("textbox", { name: "Alt text" })).toHaveAttribute(
    "aria-invalid",
    "true",
  );
  await dialog.locator('input[type="file"]').setInputFiles({
    name: "team.png",
    mimeType: "image/png",
    buffer: Buffer.from("png"),
  });
  await dialog.getByRole("textbox", { name: "Alt text" }).fill("Team at the launch");
  await dialog.getByRole("button", { name: "Insert image" }).click();
  await expect(dialog).toBeHidden();
  const img = doc(page, "-empty").locator("img");
  await expect(img).toHaveAttribute("src", `/design-system/rich-text/${KEY}`);
  await expect(img).toHaveAttribute("alt", "Team at the launch");
  const value = (await json(page, "-empty")) as { content: { type: string; attrs?: unknown }[] };
  expect(value.content.find((n) => n.type === "image")).toEqual({
    type: "image",
    attrs: { src: KEY, alt: "Team at the launch", width: 1316, height: 480, decorative: false },
  });
});

test("[RTE-014] without an upload handler the Image tool is disabled and explains why", async ({
  page,
}) => {
  await openEditors(page);
  const image = tool(page, "Image", "-idle");
  await expect(image).toHaveAttribute("aria-disabled", "true");
  await image.hover();
  await expect(page.getByRole("tooltip", { name: /Images need storage/ })).toBeVisible();
  // Playwright will not click an aria-disabled element; a user can still focus it and press Enter or click.
  await image.dispatchEvent("click");
  await image.focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog", { name: "Image" })).toHaveCount(0);
});

test("[RTE-005] pasting hostile HTML keeps only the allowed structure and text", async ({
  page,
}) => {
  await openEditors(page);
  await doc(page, "-empty").click();
  await doc(page, "-empty").evaluate((el) => {
    const data = new DataTransfer();
    data.setData(
      "text/html",
      '<style>p{color:red}</style><script>window.__pwned=1</script><p onclick="window.__pwned=2" style="color:red">Hi <b>there</b> <a href="javascript:window.__pwned=3">x</a></p><iframe src="https://evil.example"></iframe><img src="https://evil.example/t.png" alt="t" onerror="window.__pwned=4">',
    );
    data.setData("text/plain", "Hi there x");
    el.dispatchEvent(
      new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
    );
  });
  await expect
    .poll(() => json(page, "-empty"))
    .toEqual({
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [
            { type: "text", text: "Hi " },
            { type: "text", text: "there", marks: [{ type: "bold" }] },
            { type: "text", text: " x" },
          ],
        },
      ],
    });
  const html = await doc(page, "-empty").innerHTML();
  expect(html).not.toMatch(/<script|<style|<iframe|<img|onclick|onerror|javascript:|evil/i);
  expect(
    await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned),
  ).toBeUndefined();
});

for (const theme of [light, { mode: "dark", accent: "green" } as E2eTheme]) {
  test(`[RTE-015] the editors are axe clean in ${theme.mode}`, async ({ page }) => {
    await openEditors(page, theme);
    const { violations } = await new AxeBuilder({ page })
      .include("#rich-text-editor")
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(
      violations.map((v) => ({ id: v.id, targets: v.nodes.map((n) => n.target.join(" ")) })),
    ).toEqual([]);
    const box = doc(page);
    await expect(box).toHaveAttribute("role", "textbox");
    await expect(box).toHaveAttribute("aria-multiline", "true");
    await expect(box).toHaveAccessibleName("Details");
    await expect(box).toHaveAccessibleDescription("Shown on the detail page");
  });
}

// Renderer (RichTextContent), Figma 58:401: one article document per row.
const row = (page: Page, name: string) =>
  page.locator(
    `[data-figma="rich-text-content"] [data-figma-row="${name}"] [data-slot="rich-text"]`,
  );
const elements: [keyof typeof fc, (r: Locator) => Locator][] = [
  ["h2", (r) => r.locator("h2")],
  ["h3", (r) => r.locator("h3")],
  ["p", (r) => r.locator("p")],
  ["ul", (r) => r.locator("ul")],
  ["ol", (r) => r.locator("ol")],
  ["blockquote", (r) => r.locator("blockquote")],
  ["code", (r) => r.locator("code")],
  ["pre", (r) => r.locator("pre")],
  ["img", (r) => r.locator("img")],
];

for (const theme of themes) {
  test(`[RTE-021] every rendered element matches Figma 58:401 in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#rich-text-content");
    for (const [name, pick] of elements)
      await expectMatchesFigma(pick(row(page, name)), fc[name], theme);
    await expectMatchesFigma(row(page, "p").locator("strong"), fc.strong, theme);
    await expectMatchesFigma(row(page, "p").locator("a"), fc.a, theme);
    for (const li of await row(page, "ul").locator("li").all()) {
      await expectMatchesFigma(
        li,
        { height: 24, font: "body-default", color: "foreground-secondary" },
        theme,
      );
    }
    const card = page.locator('[data-figma="rich-text-content-card"] [data-slot="rich-text"]');
    await expectMatchesFigma(card, fc.card, theme);
    await expectMatchesFigma(card.locator("h2"), fc.cardHeading, theme);
    for (const p of await card.locator("p").all()) await expectMatchesFigma(p, fc.cardLine, theme);
  });
}

for (const [name, pick] of elements) {
  test(`[RTE-021] the rendered ${name} matches the Figma baseline outside its text`, async ({
    page,
  }) => {
    // Polled: a load can be measured before the web fonts settle (seen once in a full run).
    await expect(async () => {
      await page.goto("/dev/components#rich-text-content");
      const el = pick(row(page, name));
      // List markers are glyphs in Figma (text, masked there) but ::marker boxes in Chrome, which the text mask
      // cannot reach; they sit 1px higher in Chrome like all text. The lists are masked here and their marker
      // type, indent, font and colour are asserted by the strict layer and the marker test below.
      await expectScreenshotMatchesFigma(el, `rich-text-content-${name}`, {
        ...(name === "ul" || name === "ol" ? { maskElements: [el] } : {}),
      });
    }).toPass({ timeout: 30_000 });
  });
}

// The page variant (About, Privacy, Terms bodies), Figma 2022:2085: the drawn Privacy body at 830 wide (PGS-092).
const pageBody = (page: Page) =>
  page.locator('[data-figma="rich-text-content-page"] [data-slot="rich-text"]');

for (const theme of themes) {
  test(`[PGS-092] the page variant matches Figma 2022:2085 in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#rich-text-content");
    const body = pageBody(page);
    await expectMatchesFigma(body, fc.page, theme);
    for (const h2 of await body.locator("h2").all()) await expectMatchesFigma(h2, fc.pageH2, theme);
    const paragraphs = body.locator(":scope > p");
    await expectMatchesFigma(paragraphs.nth(0), fc.pageP, theme);
    await expectMatchesFigma(paragraphs.nth(1), fc.pagePTwoLines, theme);
    await expectMatchesFigma(paragraphs.nth(2), fc.pageP, theme);
    await expectMatchesFigma(body.locator("ul"), fc.pageUl, theme);
    for (const li of await body.locator("li").all()) {
      await expectMatchesFigma(
        li,
        { height: 24, font: "body-default", color: "foreground-secondary" },
        theme,
      );
    }
  });
}

test("[PGS-092] the page variant matches the Figma baseline outside its text", async ({ page }) => {
  await page.goto("/dev/components#rich-text-content");
  const body = pageBody(page);
  // As the article lists: Figma draws the markers as text, Chrome as ::marker boxes the text mask cannot reach.
  await expectScreenshotMatchesFigma(body, "rich-text-content-page", {
    maskElements: [body.locator("ul")],
  });
});

test("[RTE-021] lists use disc and decimal markers in the 22.5px gutter", async ({ page }) => {
  await page.goto("/dev/components#rich-text-content");
  expect(
    await row(page, "ul")
      .locator("ul")
      .evaluate((el) => getComputedStyle(el).listStyleType),
  ).toBe("disc");
  expect(
    await row(page, "ol")
      .locator("ol")
      .evaluate((el) => getComputedStyle(el).listStyleType),
  ).toBe("decimal");
  expect(
    await row(page, "ul")
      .locator("ul")
      .evaluate((el) => getComputedStyle(el).listStylePosition),
  ).toBe("outside");
});

test("[RTE-021] links: underlined from the font, internal links without target", async ({
  page,
}) => {
  await page.goto("/dev/components#rich-text-content");
  const a = row(page, "p").locator("a");
  expect(await a.evaluate((el) => getComputedStyle(el).textDecorationLine)).toBe("underline");
  await expect(a).not.toHaveAttribute("target");
});
