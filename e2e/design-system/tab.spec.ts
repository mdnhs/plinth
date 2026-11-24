import { expect, test, type Page } from "@playwright/test";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { applyTheme, type E2eTheme } from "../support/theme";
import { tabFigma } from "../../src/shared/ui/tab/tab.figma";

const light: E2eTheme = { mode: "light", accent: "green" };
const themes: E2eTheme[] = [
  light,
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const RING = /color\(srgb 0\.133333 0\.772549 0\.368627 \/ 0\.3\) 0px 0px 0px 3px$/;
const states = ["default", "active"] as const;

const frame = (page: Page, v: string) => page.locator(`[data-figma="tab-${v}"]`);
const tab = (page: Page, v: string) => frame(page, v).locator('[role="tab"]').first();
const live = (page: Page, name: string) =>
  frame(page, "live").getByRole("tab", { name: new RegExp(name) });

for (const theme of themes) {
  for (const s of states) {
    test(`[DSN-097] ${s} matches Figma in ${theme.mode}/${theme.accent}`, async ({ page }) => {
      await page.goto("/dev/components#tab");
      await expectMatchesFigma(tab(page, s), tabFigma[s], theme);
      await expectMatchesFigma(
        tab(page, s).locator('[data-slot="tab-count"]'),
        s === "active" ? tabFigma.countActive : tabFigma.countDefault,
        theme,
      );
    });
  }
}

for (const s of states) {
  test(`[DSN-096] ${s} matches the Figma baseline outside its text`, async ({ page }) => {
    await page.goto("/dev/components#tab");
    await applyTheme(page, light);
    await expectScreenshotMatchesFigma(frame(page, s), `tab-${s}`);
  });
}

test("[DSN-096] Active has the 2px foreground underline and is 43 high, Default none and 42 high", async ({
  page,
}) => {
  await page.goto("/dev/components#tab");
  const bottom = (v: string) =>
    tab(page, v).evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.borderBottomWidth, s.borderTopWidth, s.borderBottomStyle];
    });
  expect((await bottom("active"))[0]).toBe("2px");
  expect((await bottom("active"))[1]).toBe("0px");
  expect((await bottom("default"))[0]).toBe("0px");
  expect((await tab(page, "active").boundingBox())!.height).toBe(43);
  expect((await tab(page, "default").boundingBox())!.height).toBe(42);
});

test("[DSN-096] the label starts 2px in, the count pill sits 6px after it, 11px from the top", async ({
  page,
}) => {
  await page.goto("/dev/components#tab");
  const t = (await tab(page, "default").boundingBox())!;
  const pill = (await tab(page, "default").locator('[data-slot="tab-count"]').boundingBox())!;
  // The text box of the label (a bare text node), by range.
  const label = await tab(page, "default").evaluate((el) => {
    const r = document.createRange();
    r.setStart(el.firstChild!, 0);
    r.setEnd(el.firstChild!, el.firstChild!.textContent!.length);
    const b = r.getBoundingClientRect();
    return { x: b.x, right: b.right };
  });
  expect(label.x - t.x).toBe(2);
  expect(pill.x - label.right).toBeCloseTo(6, 1);
  expect(pill.y - t.y).toBe(11);
});

test("[DSN-098] the tablist has one tab stop (the selected tab); focus shows the ring without touching the border", async ({
  page,
}) => {
  await page.goto("/dev/components#tab");
  await live(page, "All").focus();
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.getAttribute("role"))).not.toBe("tab");
  await page.keyboard.press("Shift+Tab");
  await expect(live(page, "All")).toBeFocused();
  expect(await live(page, "All").evaluate((el) => getComputedStyle(el).boxShadow)).toMatch(RING);
  await expect(live(page, "Unread")).toHaveAttribute("tabindex", "-1");
  // The ring must not touch the border: the Active underline stays 2px and the tab keeps its height
  // (the ring-focus utility would set a 1px border on all sides).
  const focused = await live(page, "All").evaluate((el) => [
    getComputedStyle(el).borderBottomWidth,
    getComputedStyle(el).borderTopWidth,
    el.getBoundingClientRect().height,
  ]);
  expect(focused).toEqual(["2px", "0px", 43]);
});

test("[DSN-098] Arrow keys, Home and End move focus and select the tab, and the underline follows", async ({
  page,
}) => {
  await page.goto("/dev/components#tab");
  await live(page, "All").focus();
  await page.keyboard.press("ArrowRight");
  await expect(live(page, "Unread")).toBeFocused();
  await expect(live(page, "Unread")).toHaveAttribute("aria-selected", "true");
  await expect(live(page, "All")).toHaveAttribute("aria-selected", "false");
  expect(await live(page, "Unread").evaluate((el) => getComputedStyle(el).borderBottomWidth)).toBe(
    "2px",
  );
  await page.keyboard.press("End");
  await expect(live(page, "Archived")).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(live(page, "All")).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(live(page, "Archived")).toBeFocused();
  await page.keyboard.press("Home");
  await expect(live(page, "All")).toBeFocused();
});

test("[DSN-098] with forced colors the selected tab keeps its 2px underline (not colour alone)", async ({
  page,
}) => {
  await page.emulateMedia({ forcedColors: "active" });
  await page.goto("/dev/components#tab");
  expect(await tab(page, "active").evaluate((el) => getComputedStyle(el).borderBottomWidth)).toBe(
    "2px",
  );
  await expect(tab(page, "active")).toHaveAttribute("aria-selected", "true");
});

test("[DSN-098] the Tab key from the page reaches a tablist with no selected tab (first tab is the stop)", async ({
  page,
}) => {
  await page.goto("/dev/components#tab");
  const first = tab(page, "default");
  await expect(first).toHaveAttribute("tabindex", "0");
  await first.evaluate((el) => {
    // Start just before it: focus the previous focusable element, then press Tab.
    const prev = document.createElement("button");
    prev.id = "tab-probe";
    el.closest("[data-figma]")!.before(prev);
    prev.focus();
  });
  await page.keyboard.press("Tab");
  await expect(first).toBeFocused();
});

test("[DSN-098] with no selection the controlled tablist has one tab stop, and still exactly one after arrow-key selection", async ({
  page,
}) => {
  await page.goto("/dev/components#tab");
  const tabs = frame(page, "fallback").locator('[role="tab"]');
  const stops = () => frame(page, "fallback").locator('[role="tab"][tabindex="0"]').count();
  expect(await stops()).toBe(1);
  await expect(tabs.first()).toHaveAttribute("tabindex", "0");
  await tabs.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  expect(await stops()).toBe(1);
  await expect(tabs.nth(1)).toHaveAttribute("tabindex", "0");
  await expect(tabs.first()).toHaveAttribute("tabindex", "-1");
});
