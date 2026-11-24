import { expect, test, type Locator, type Page } from "../support/gallery-test";
import { expectMatchesFigma } from "../support/figma-expect";
import { parseCssColor } from "../support/figma-compare";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { accentRgba, nearRgba, resolvedRgba, tokenRgba } from "../support/resolved-color";
import {
  stickyNavbarBlur,
  stickyNavbarDemoSections,
  stickyNavbarFigma as f,
  stickyNavbarFillAlpha,
  stickyNavbarVariants,
} from "../../src/shared/ui/sticky-navbar/sticky-navbar.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];

const frame = (page: Page, v: string) => page.locator(`[data-figma="sticky-navbar-${v}"]`);
const bar = (scope: Locator) => scope.locator('[data-slot="sticky-navbar"]');
const links = (scope: Locator) => scope.locator('[data-slot="nav-link"]');
const live = (page: Page) => page.locator('[data-figma="sticky-navbar-live"]');

for (const v of stickyNavbarVariants) {
  test(`[DSN-105] Active=${v.name} (${v.nodeId}) matches the Figma baseline outside its text`, async ({
    page,
  }) => {
    await page.goto("/dev/components#sticky-navbar");
    await applyTheme(page, light);
    const b = bar(frame(page, v.name));
    await expectScreenshotMatchesFigma(frame(page, v.name), `sticky-navbar-${v.name}`, {
      // The 28px picture: Figma and Chrome resample it differently (source, size and radius: strict layer).
      maskImages: true,
      // Education and Blog: Figma draws the progress line 1094 and 1296 px wide over the 896 bar (and past
      // it, so the render is 930 wide); the code caps it at the bar width, so the line and everything
      // outside the bar are masked there. The line itself is compared in the four other variants.
      maskOutside: b,
      ...(v.renderWidth === 930
        ? { maskElements: [b.locator('[data-slot="scroll-progress"]')] }
        : {}),
    });
  });

  for (const theme of themes) {
    test(`[DSN-106] Active=${v.name} geometry and styles equal Figma in ${theme.mode}/${theme.accent}`, async ({
      page,
    }) => {
      await page.goto("/dev/components#sticky-navbar");
      const fr = frame(page, v.name);
      await expectMatchesFigma(bar(fr), f.bar, theme);
      await expectMatchesFigma(fr.locator('[data-slot="navbar-fill"]'), f.fill, theme);
      await expectMatchesFigma(fr.locator('[data-slot="navbar-border"]'), f.hairline, theme);
      await expectMatchesFigma(fr.locator('[data-slot="sticky-navbar-inner"]'), f.inner, theme);
      await expectMatchesFigma(fr.locator('[data-slot="navbar-brand"]'), f.brand, theme);
      await expectMatchesFigma(fr.locator('[data-slot="navbar-brand"] img'), f.avatar, theme);
      await expectMatchesFigma(fr.locator('[data-slot="navbar-name"]'), f.name, theme);
      await expectMatchesFigma(fr.locator('[data-slot="sticky-navbar-links"]'), f.links, theme);
      const activeIndex = stickyNavbarVariants.indexOf(v);
      for (let i = 0; i < v.links.length; i++) {
        await expectMatchesFigma(
          links(fr).nth(i),
          { ...(i === activeIndex ? f.linkActive : f.link), width: v.links[i]! },
          theme,
        );
      }
      await expectMatchesFigma(
        fr.locator('[aria-current="location"] [data-indicator]'),
        { ...f.indicator, width: v.links[activeIndex]! - 24 },
        theme,
      );
      await expectMatchesFigma(fr.locator('[data-slot="button"]'), f.contact, theme);
      await expectMatchesFigma(
        fr.locator('[data-slot="scroll-progress"]'),
        { ...f.progress, width: Math.min(896, v.progressPx) },
        theme,
      );
    });
  }

  test(`[DSN-105] Active=${v.name}: positions, active link and progress line as in Figma`, async ({
    page,
  }) => {
    await page.goto("/dev/components#sticky-navbar");
    const fr = frame(page, v.name);
    const b = (await bar(fr).boundingBox())!;
    const f0 = (await fr.boundingBox())!;
    expect([b.x - f0.x, b.y - f0.y]).toEqual([2, 1]);
    const linksBox = (await fr.locator('[data-slot="sticky-navbar-links"]').boundingBox())!;
    expect(linksBox.x - b.x).toBe(127);
    for (let i = 0; i < 6; i++) {
      const l = (await links(fr).nth(i).boundingBox())!;
      expect(l.x - linksBox.x, `link ${i}`).toBe(v.linkX[i]);
      expect([l.y - b.y, l.height]).toEqual([0, 56]);
    }
    const current = fr.locator('[aria-current="location"]');
    await expect(current).toHaveCount(1);
    await expect(current).toHaveAttribute("href", `#${v.activeId}`);
    // Indicator: 12px in from each side, its bottom on the bar's bottom edge (over the hairline).
    const c = (await current.boundingBox())!;
    const ind = (await current.locator("[data-indicator]").boundingBox())!;
    expect([ind.x - c.x, ind.y + ind.height]).toEqual([12, b.y + 56]);
    const brand = (await fr.locator('[data-slot="navbar-brand"]').boundingBox())!;
    expect([brand.x - b.x, brand.y - b.y]).toEqual([24, 14]);
    const btn = (await fr.locator('[data-slot="button"]').boundingBox())!;
    expect([btn.x - b.x, btn.y - b.y]).toEqual([789, 9]);
    const p = (await fr.locator('[data-slot="scroll-progress"]').boundingBox())!;
    expect([p.x - b.x, p.y - b.y, p.height]).toEqual([0, 0, 2]);
    expect(p.width).toBeCloseTo(Math.min(896, v.progressPx), 0);
  });
}

for (const theme of themes) {
  test(`[DSN-106] the bar surface: background at 85%, backdrop blur 8px, Shadow/xs drop-shadow, accent progress line in ${theme.mode}/${theme.accent}`, async ({
    page,
  }) => {
    await page.goto("/dev/components#sticky-navbar");
    await applyTheme(page, theme);
    const fr = frame(page, "projects");
    const fill = fr.locator('[data-slot="navbar-fill"]');
    const surface = fr.locator('[data-slot="navbar-surface"]');
    const [r, g, b] = tokenRgba("background", theme);
    const got = await resolvedRgba(fill, "backgroundColor");
    expect(nearRgba(got, [r, g, b, stickyNavbarFillAlpha]), `fill ${got}`).toBe(true);
    expect(await surface.evaluate((el) => getComputedStyle(el).filter)).toBe(
      "drop-shadow(rgba(0, 0, 0, 0.08) 0px 1px 1px)",
    );
    expect(await bar(fr).evaluate((el) => getComputedStyle(el).backdropFilter)).toBe(
      `blur(${stickyNavbarBlur}px)`,
    );
    const gradient = await fr
      .locator('[data-slot="scroll-progress"]')
      .evaluate((el) => getComputedStyle(el).backgroundImage);
    // Every colour of the gradient, in order: 600 transparent, 600 at 35%, four straight-alpha stops, 500, 300, 100.
    const colors = (gradient.match(/rgba?\([^)]*\)|color\(srgb[^)]*\)/g) ?? []).map(parseCssColor);
    expect(
      gradient.startsWith("linear-gradient(90deg in srgb") ||
        gradient.startsWith("linear-gradient(in srgb 90deg"),
    ).toBe(true);
    expect(colors).toHaveLength(9);
    const [c600, c500, c300, c100] = [600, 500, 300, 100].map((step) => accentRgba(step, theme));
    expect(nearRgba(colors[1]!, [c600![0], c600![1], c600![2], 0.35])).toBe(true);
    expect(nearRgba(colors[6]!, c500!)).toBe(true);
    expect(nearRgba(colors[7]!, c300!)).toBe(true);
    expect(nearRgba(colors[8]!, c100!)).toBe(true);
    expect(colors[0]![3]).toBe(0);
  });
}

test("[DSN-107] the section links are a named nav of in-page anchors; Tab order and the focus ring", async ({
  page,
}) => {
  await page.goto("/dev/components#sticky-navbar");
  const fr = frame(page, "projects");
  const nav = fr.getByRole("navigation", { name: "Sections" });
  await expect(nav.getByRole("link")).toHaveText([
    "Experience",
    "Projects",
    "GitHub",
    "Stack",
    "Education",
    "Blog",
  ]);
  await expect(nav.getByRole("link", { name: "Projects" })).toHaveAttribute(
    "aria-current",
    "location",
  );
  await expect(nav.locator("[aria-current]")).toHaveCount(1);
  const first = nav.getByRole("link").first();
  await first.focus();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
  const before = (await first.boundingBox())!;
  const ring = await first.evaluate((el) => {
    const s = getComputedStyle(el);
    return [s.boxShadow, s.borderTopWidth, s.borderTopColor];
  });
  expect(ring[0]).toContain("0px 0px 0px 3px");
  expect(ring[1]).toBe("1px");
  // The ring is not clipped: the bar clips only horizontally.
  for (const el of [fr.locator('[data-slot="sticky-navbar-inner"]'), nav]) {
    expect(await el.evaluate((n) => getComputedStyle(n).overflowY)).toBe("visible");
  }
  // The bar layout keeps the 56px box while focused (border-box; the -1px margin keeps neighbours still).
  expect(before.height).toBe(56);
  for (const name of ["Projects", "GitHub", "Stack", "Education", "Blog"]) {
    await page.keyboard.press("Tab");
    await expect(nav.getByRole("link", { name })).toBeFocused();
  }
  await page.keyboard.press("Tab");
  await expect(fr.getByRole("link", { name: "Contact" })).toBeFocused();
});

test.describe("live sticky navbar on a long page", () => {
  const sectionTop = (page: Page, id: string) =>
    page.locator(`#${id}`).evaluate((el) => el.getBoundingClientRect().top);

  test("[DSN-105] stays at the top while the page scrolls through its sections; the active link follows", async ({
    page,
  }) => {
    await page.goto("/dev/components#sticky-navbar");
    const b = bar(live(page));
    const nav = live(page).getByRole("navigation", { name: "Sections" });
    const ids = stickyNavbarDemoSections.map((s) => s.id);
    for (const id of ids) {
      // The section's top right under the bar (56), then 200px further: the bar stays at the viewport top.
      for (const below of [56, -200]) {
        const top = await sectionTop(page, id);
        await page.evaluate((y) => window.scrollBy(0, y), top - below);
        await expect(nav.locator('[aria-current="location"]')).toHaveAttribute("href", `#${id}`);
        // Scroll positions are whole pixels and the gallery's section tops fractional: within half a pixel.
        expect(Math.abs((await b.boundingBox())!.y), `${id} ${below}`).toBeLessThan(0.5);
      }
    }
    // Back up: half way into the band of the first section again.
    const top = await sectionTop(page, ids[0]!);
    await page.evaluate((y) => window.scrollBy(0, y), top - 200);
    await expect(nav.locator('[aria-current="location"]')).toHaveAttribute("href", `#${ids[0]}`);
  });

  test("[DSN-105] the progress line width equals the page scroll position", async ({ page }) => {
    await page.goto("/dev/components#sticky-navbar");
    const line = bar(live(page)).locator('[data-slot="scroll-progress"]');
    const top = await sectionTop(page, "demo-github");
    await page.evaluate((y) => window.scrollBy(0, y), top);
    for (const fraction of [0.25, 0.5, 0.75, 1]) {
      await page.evaluate((fr) => {
        const max = document.documentElement.scrollHeight - innerHeight;
        window.scrollTo(0, Math.round(max * fr));
      }, fraction);
      await expect
        .poll(async () => {
          const [w, barW, expected] = await line.evaluate((el) => {
            const max = document.documentElement.scrollHeight - innerHeight;
            return [
              el.getBoundingClientRect().width,
              el.parentElement!.getBoundingClientRect().width,
              scrollY / max,
            ];
          });
          return Math.abs(w / barW - expected);
        })
        .toBeLessThan(0.001);
    }
  });

  test("[DSN-105] clicking a section link scrolls to the anchor and makes it active", async ({
    page,
  }) => {
    await page.goto("/dev/components#sticky-navbar");
    const nav = live(page).getByRole("navigation", { name: "Sections" });
    await page.evaluate(
      (y) => window.scrollBy(0, y),
      (await sectionTop(page, "demo-experience")) - 100,
    );
    for (const id of ["demo-education", "demo-projects"]) {
      await nav.locator(`a[href="#${id}"]`).click();
      // scroll-margin-top 56: the section starts right under the sticky bar.
      await expect.poll(async () => Math.abs((await sectionTop(page, id)) - 56)).toBeLessThan(0.5);
      await expect(nav.locator('[aria-current="location"]')).toHaveAttribute("href", `#${id}`);
    }
  });

  test("[DSN-105] the last section is active at the bottom of the page section list", async ({
    page,
  }) => {
    await page.goto("/dev/components#sticky-navbar");
    const nav = live(page).getByRole("navigation", { name: "Sections" });
    await nav.locator('a[href="#demo-blog"]').click();
    await expect(nav.locator('[aria-current="location"]')).toHaveAttribute("href", "#demo-blog");
  });
});
