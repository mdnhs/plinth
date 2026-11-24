import { expect, test, type Locator, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { nearRgba, resolvedRgba, tokenRgba } from "../support/resolved-color";
import {
  mobileNavbarDemoSections,
  mobileNavbarFigma as f,
  mobileNavbarLayout as L,
} from "../../src/shared/ui/mobile-navbar/mobile-navbar.figma";
import { sheetFigma } from "../../src/shared/ui/sheet/sheet.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const closed = (page: Page) => page.locator('[data-figma="mobile-navbar-closed"]');
const openFrame = (page: Page) => page.locator('[data-figma="mobile-navbar-open"]');
const bar = (scope: Locator) => scope.locator('[data-slot="mobile-navbar"]');
const sheet = (page: Page) => openFrame(page).locator('[data-slot="sheet-content"]');
const live = (page: Page) => page.locator('[data-figma="mobile-navbar-live"]');
// By slot, not role: while the modal sheet is open everything outside it is aria-hidden.
const menuButton = (scope: Locator) => scope.locator('[data-slot="mobile-navbar-menu-button"]');
const modal = (page: Page) => page.locator('body > [data-slot="sheet-content"]');

const rel = async (child: Locator, parent: Locator) => {
  const [c, p] = await Promise.all([child.boundingBox(), parent.boundingBox()]);
  return [c!.x - p!.x, c!.y - p!.y];
};

test("[DSN-108] State=Closed (150:534) matches the Figma baseline outside its text", async ({
  page,
}) => {
  await page.goto("/dev/components#mobile-navbar");
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(closed(page), "mobile-navbar-closed", {
    // The 28px picture (resampling), and the Shadow/xs bleed around the bar (Figma renders it darker;
    // the filter value is asserted strictly), as for the desktop bar.
    maskImages: true,
    maskOutside: bar(closed(page)),
    // Measured 56 differing pixels off the corner arcs (budget 8 + 2 x 4): Figma snaps the 20px menu-01's
    // horizontal strokes (y 3.33 and 16.67) to whole rows and Chrome anti-aliases them over two (about 28),
    // the 18px mail-01 about 15, the rest on the 40px circles' edges between the arc bands. 8 + 2 x 25 = 58.
    // Compensation: both icons' size, offset and colour are strict ([DSN-108] positions, [DSN-109]).
    iconBudget: 25,
  });
});

test("[DSN-108] State=Open (158:432) matches the Figma baseline outside its text (scrim, bar and footer slot masked)", async ({
  page,
}) => {
  await page.goto("/dev/components#mobile-navbar");
  await applyTheme(page, light);
  await expectScreenshotMatchesFigma(openFrame(page), "mobile-navbar-open", {
    // Everything outside the sheet is the scrim over the bar and the page (Figma: unbound #000 at 45%; the
    // code: `overlay` at 45%, asserted strictly; docs/figma-issues.md). The footer's buttons, socials and
    // availability are page content passed as a slot: masked, the footer box (border, padding) is strict.
    maskOutside: sheet(page),
    maskImages: true,
    maskElements: [
      sheet(page).locator('[data-slot="mobile-menu-footer"] > *').first(),
      sheet(page).locator('[data-slot="mobile-menu-footer"] > *').nth(1),
    ],
  });
});

for (const theme of themes) {
  test(`[DSN-109] State=Closed geometry and styles equal Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#mobile-navbar");
    const b = bar(closed(page));
    await expectMatchesFigma(b, f.bar, theme);
    await expectMatchesFigma(b.locator('[data-slot="navbar-brand"] img'), f.avatar, theme);
    await expectMatchesFigma(b.locator('[data-slot="navbar-name"]'), f.name, theme);
    await expectMatchesFigma(b.locator('[data-slot="mobile-navbar-contact"]'), f.contact, theme);
    await expectMatchesFigma(
      b.locator('[data-slot="mobile-navbar-menu-button"]'),
      f.menuButton,
      theme,
    );
    await expectMatchesFigma(b.locator('[data-slot="scroll-progress"]'), f.progress, theme);
    const [r, g, bl] = tokenRgba("background", theme);
    expect(
      nearRgba(await resolvedRgba(b.locator('[data-slot="navbar-fill"]'), "backgroundColor"), [
        r,
        g,
        bl,
        0.85,
      ]),
    ).toBe(true);
    expect(await b.evaluate((el) => getComputedStyle(el).backdropFilter)).toBe("blur(8px)");
    expect(
      await b.locator('[data-slot="navbar-surface"]').evaluate((el) => getComputedStyle(el).filter),
    ).toBe("drop-shadow(rgba(0, 0, 0, 0.08) 0px 1px 1px)");
  });

  test(`[DSN-109] State=Open menu sheet geometry and styles equal Figma in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#mobile-navbar");
    const s = sheet(page);
    await expectMatchesFigma(s, { ...sheetFigma.right, height: 844 }, theme);
    const header = s.locator('[data-slot="mobile-menu-header"]');
    await expectMatchesFigma(header, f.header, theme);
    await expectMatchesFigma(header.locator('[data-slot="avatar"]'), f.headerAvatar, theme);
    const title = s.locator('[data-slot="mobile-menu-title"]');
    await expectMatchesFigma(title, f.title, theme);
    await expectMatchesFigma(title.locator("p").first(), f.fullName, theme);
    await expectMatchesFigma(title.locator("p").nth(1), f.role, theme);
    await expectMatchesFigma(s.locator('[data-slot="mobile-menu-close"]'), f.close, theme);
    const label = s.locator('[data-slot="mobile-menu-label"]');
    await expectMatchesFigma(label, f.groupLabel, theme);
    await expectMatchesFigma(label.locator("p"), f.groupText, theme);
    await expectMatchesFigma(s.locator('[data-slot="mobile-menu-nav"]'), f.nav, theme);
    const rows = s.locator('[data-slot="mobile-menu-row"]');
    await expect(rows).toHaveCount(7);
    for (let i = 0; i < 7; i++)
      await expectMatchesFigma(rows.nth(i), i === 1 ? f.rowActive : f.row, theme);
    await expectMatchesFigma(
      s.locator('[data-slot="mobile-menu-active-line"]'),
      f.activeLine,
      theme,
    );
    await expectMatchesFigma(s.locator('[data-slot="mobile-menu-footer"]'), f.footer, theme);
    // Label/Default Strong (15 SemiBold Manrope) on the active row: no project text style, checked here.
    const strong = await rows.nth(1).evaluate((el) => {
      const c = getComputedStyle(el);
      return [c.fontFamily.includes("Manrope"), c.fontSize, c.fontWeight, c.lineHeight];
    });
    expect(strong).toEqual([true, "15px", "600", "20px"]);
  });
}

test("[DSN-108] positions and texts of the bar and the menu sheet are Figma's", async ({
  page,
}) => {
  await page.goto("/dev/components#mobile-navbar");
  const b = bar(closed(page));
  expect(await rel(b, closed(page))).toEqual([2, 1]);
  expect(await rel(b.locator('[data-slot="navbar-brand"] img'), b)).toEqual([...L.avatar]);
  expect(await rel(b.locator('[data-slot="navbar-name"]'), b)).toEqual([...L.name]);
  expect(await rel(b.locator('[data-slot="mobile-navbar-contact"]'), b)).toEqual([...L.contact]);
  expect(await rel(b.locator('[data-slot="mobile-navbar-menu-button"]'), b)).toEqual([
    ...L.menuButton,
  ]);
  for (const [slot, size, at] of [
    ["mobile-navbar-contact", 18, 11],
    ["mobile-navbar-menu-button", 20, 10],
  ] as const) {
    const icon = b.locator(`[data-slot="${slot}"] svg`);
    expect((await icon.boundingBox())!.width).toBe(size);
    expect(await rel(icon, b.locator(`[data-slot="${slot}"]`))).toEqual([at, at]);
  }

  const frame = openFrame(page);
  const s = sheet(page);
  const sb = (await s.boundingBox())!;
  const fb = (await frame.boundingBox())!;
  expect([sb.x - fb.x, sb.y - fb.y, sb.width, sb.height]).toEqual([...L.sheet]);
  for (const [slot, at] of [
    ["mobile-menu-header", L.header],
    ["mobile-menu-title", L.title],
    ["mobile-menu-close", L.close],
    ["mobile-menu-label", L.groupLabel],
    ["mobile-menu-nav", L.nav],
    ["mobile-menu-footer", L.footer],
  ] as const)
    expect(await rel(s.locator(`[data-slot="${slot}"]`), s), slot).toEqual([...at]);
  expect(await rel(s.locator('[data-slot="avatar"]'), s)).toEqual([...L.headerAvatar]);
  expect(await rel(s.locator('[data-slot="mobile-menu-label"] p'), s)).toEqual([...L.groupText]);
  const close = s.locator('[data-slot="mobile-menu-close"]');
  expect(await rel(close.locator("svg"), close)).toEqual([9, 9]);
  expect((await close.locator("svg").boundingBox())!.width).toBe(18);
  const rows = s.locator('[data-slot="mobile-menu-row"]');
  for (let i = 0; i < 7; i++) expect(await rel(rows.nth(i), s)).toEqual([L.rowX, L.rowY[i]]);
  expect(await rel(s.locator('[data-slot="mobile-menu-active-line"]'), rows.nth(1))).toEqual([
    0, 11,
  ]);
  await expect(rows).toHaveText([
    "Experience",
    "Projects",
    "GitHub",
    "Tech stack",
    "Education",
    "Blog",
    "Let’s Talk",
  ]);
  // Figma text boxes are whole pixels: Chrome's natural widths are within 1px below them.
  for (const [loc, w] of [
    [s.locator('[data-slot="mobile-menu-title"] p').first(), 86],
    [s.locator('[data-slot="mobile-menu-title"] p').nth(1), 149],
    [s.locator('[data-slot="mobile-menu-label"] p'), 94],
  ] as const) {
    const width = (await loc.boundingBox())!.width;
    expect(width).toBeGreaterThan(w - 1);
    // Mono/Eyebrow uppercase with 1.32px tracking renders 95.05 in Chrome for Figma's 94.
    expect(width).toBeLessThan(w + 1.1);
  }
  await expect(s.locator('[data-slot="mobile-menu-label"] p')).toHaveCSS(
    "text-transform",
    "uppercase",
  );
});

test.describe("live mobile navbar (390x844)", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  const go = async (page: Page) => {
    await page.goto("/dev/components#mobile-navbar-live");
    await page.evaluate(() =>
      document.querySelector('[data-figma="mobile-navbar-live"]')!.scrollIntoView(),
    );
  };

  test("[DSN-110] Enter and Space on the menu button open the sheet; Escape closes it and focus returns", async ({
    page,
  }) => {
    await go(page);
    const button = menuButton(live(page));
    for (const key of ["Enter", " "]) {
      await button.focus();
      await page.keyboard.press(key);
      await expect(page.getByRole("dialog", { name: "Menu" })).toBeVisible();
      await expect(button).toHaveAttribute("aria-expanded", "true");
      expect(await modal(page).evaluate((m) => m.contains(document.activeElement))).toBe(true);
      await page.keyboard.press("Escape");
      await expect(modal(page)).toHaveCount(0);
      await expect(button).toBeFocused();
      await expect(button).toHaveAttribute("aria-expanded", "false");
    }
  });

  test("[DSN-110] focus is trapped in the sheet; every row and button is reachable with Tab", async ({
    page,
  }) => {
    await go(page);
    await menuButton(live(page)).click();
    await expect(modal(page)).toBeVisible();
    const reached = new Set<string>();
    for (let i = 0; i < 16; i++) {
      await page.keyboard.press("Tab");
      const inside = await modal(page).evaluate((m) => m.contains(document.activeElement));
      expect(inside).toBe(true);
      reached.add(
        await page.evaluate(
          () =>
            document.activeElement!.getAttribute("aria-label") ??
            document.activeElement!.textContent!,
        ),
      );
    }
    for (const name of ["Close menu", "Experience", "Tech stack", "Blog", "Let’s Talk", "Resume"])
      expect(reached).toContain(name);
    // A focused row shows the focus glow and outline.
    const row = modal(page).locator('[data-slot="mobile-menu-row"]', { hasText: "GitHub" });
    await row.focus();
    const ring = await row.evaluate((el) => [
      getComputedStyle(el).boxShadow,
      getComputedStyle(el).outlineStyle,
    ]);
    expect(ring[0]).toContain("0px 0px 0px 3px");
    expect(ring[1]).toBe("solid");
    await page.keyboard.press("Shift+Tab");
    expect(await modal(page).evaluate((m) => m.contains(document.activeElement))).toBe(true);
  });

  test("[DSN-110] the Close menu button and the scrim close it; focus returns to the menu button", async ({
    page,
  }) => {
    await go(page);
    const button = menuButton(live(page));
    await button.click();
    await modal(page).getByRole("button", { name: "Close menu" }).click();
    await expect(modal(page)).toHaveCount(0);
    await expect(button).toBeFocused();
    await button.click();
    await expect(modal(page)).toBeVisible();
    await page.mouse.click(20, 400);
    await expect(modal(page)).toHaveCount(0);
    await expect(button).toBeFocused();
  });

  test("[DSN-110] activating a row with the keyboard closes the sheet, scrolls to the section and marks it", async ({
    page,
  }) => {
    await go(page);
    const button = menuButton(live(page));
    for (const id of ["m-education", "m-github"]) {
      await button.click();
      const row = modal(page).locator(`a[href="#${id}"]`);
      await row.focus();
      await page.keyboard.press("Enter");
      await expect(modal(page)).toHaveCount(0);
      await expect
        .poll(() =>
          page.locator(`#${id}`).evaluate((el) => Math.abs(el.getBoundingClientRect().top - 56)),
        )
        .toBeLessThan(0.5);
      await expect(button).toBeFocused();
      await button.click();
      await expect(modal(page).locator('[aria-current="location"]')).toHaveAttribute(
        "href",
        `#${id}`,
      );
      await page.keyboard.press("Escape");
    }
  });

  test("[DSN-109] the bar sticks to the top; the portalled sheet follows Dark and the accent", async ({
    page,
  }) => {
    await go(page);
    const b = bar(live(page));
    for (const s of mobileNavbarDemoSections.slice(1, 4)) {
      await page.locator(`#${s.id}`).evaluate((el) => el.scrollIntoView());
      expect(Math.abs((await b.boundingBox())!.y)).toBeLessThan(0.5);
    }
    for (const theme of themes.slice(1)) {
      await applyTheme(page, theme);
      await go(page);
      await menuButton(live(page)).click();
      await expectMatchesFigma(modal(page), { ...sheetFigma.right, height: 844 }, theme);
      await expectMatchesFigma(
        modal(page).locator('[data-slot="mobile-menu-active-line"]'),
        f.activeLine,
        theme,
      );
      await page.keyboard.press("Escape");
    }
  });
});
