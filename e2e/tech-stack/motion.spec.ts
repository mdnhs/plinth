import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  techUndrawnFigma,
  type Width,
} from "../../src/features/tech-stack/components/public/tech-stack-public.figma";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { PUBLIC_DISPLAY, PUBLIC_STACK } from "../fixtures/tech-stack/public";
import { e2eDbLock } from "../support/db-lock";
import { openFixture, setPageTheme, type PublicFixture } from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import {
  clearPublicStack,
  expectGroupFocusOutline,
  groups,
  openHome,
  seedPublicStack,
  serveStackLogos,
  strictSection,
} from "../support/tech-stack-public";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * Auto-scroll of the home Tech Stack section (TEC-064, OD-175; undrawn): the CSS loop at the speed's duration, paused
 * on hover and on focus within, off under `prefers-reduced-motion` where the layout equals the drawn static wrap
 * (TEC-061's strict layer), and the copy hidden from assistive technology. Production server, test branch.
 */

// Seeding through the database and the admin API takes a few seconds per test.
test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const WIDTHS = {
  "desktop-1920": 1920,
  "desktop-1440": 1440,
  "tablet-768": 768,
  "mobile-390": 390,
} as const;
const widthOf = (info: TestInfo): Width => WIDTHS[info.project.name as keyof typeof WIDTHS];
const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const MOVING = { ...PUBLIC_DISPLAY, autoScroll: true };

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicStack(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await serveStackLogos(page);
});

const track = (page: Page, i = 0) =>
  groups(page).nth(i).locator('[data-slot="tech-marquee-track"]');
const animation = (page: Page, i = 0) =>
  track(page, i).evaluate((el) => {
    const s = getComputedStyle(el);
    return {
      name: s.animationName,
      duration: s.animationDuration,
      state: s.animationPlayState,
      timing: s.animationTimingFunction,
    };
  });
const translateX = (page: Page) =>
  track(page).evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41);

test("[TEC-064] with Auto-scroll on each group's line runs the loop at the speed's duration", async ({
  page,
}) => {
  for (const [speed, seconds] of [
    ["slow", "40s"],
    ["medium", "25s"],
    ["fast", "15s"],
  ] as const) {
    await seedPublicStack(fx!, PUBLIC_STACK, { ...MOVING, scrollSpeed: speed });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await openHome(page);
    // The first request after the settings change may still get the previous page (stale while revalidating).
    await expect
      .poll(
        async () => {
          const now = await animation(page);
          if (now.duration !== seconds) await openHome(page);
          return now.duration;
        },
        { timeout: 15_000, intervals: [250, 500, 1000] },
      )
      .toBe(seconds);
    for (const i of [0, 1, 2])
      expect(await animation(page, i), `${speed} group ${i}`).toEqual({
        name: "tech-marquee",
        duration: seconds,
        state: "running",
        timing: "linear",
      });
  }
  // It moves: the line is further left a moment later.
  await page.mouse.move(0, 0);
  const before = await translateX(page);
  await expect.poll(() => translateX(page)).toBeLessThan(before - 2);
  // One line of pills, 8 apart, the copy after them (the track holds the pills twice).
  const line = groups(page).nth(0).locator('[data-slot="tech-group-list"]');
  await expectMatchesFigma(line, techUndrawnFigma.marqueeLine, light);
  await setPageTheme(page, "dark", "green");
  await expectMatchesFigma(line, techUndrawnFigma.marqueeLine, dark);
  await expect(groups(page).nth(0).locator('[data-slot="tech-pill"]')).toHaveCount(14);
});

test("[TEC-064] the line pauses while its group is hovered and while it holds focus", async ({
  page,
}) => {
  await seedPublicStack(fx!, PUBLIC_STACK, MOVING);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openHome(page);
  const touch = await page.evaluate(() => !matchMedia("(hover: hover)").matches);
  if (!touch) {
    await page.mouse.move(0, 0);
    expect((await animation(page)).state).toBe("running");
    await groups(page).nth(0).locator('[data-slot="tech-marquee"]').hover();
    await expect.poll(async () => (await animation(page)).state).toBe("paused");
    // Paused means it no longer moves.
    const held = await translateX(page);
    await page.waitForTimeout(300);
    expect(await translateX(page)).toBe(held);
    // Other groups keep moving.
    expect((await animation(page, 1)).state).toBe("running");
    await page.mouse.move(0, 0);
    await expect.poll(async () => (await animation(page)).state).toBe("running");
  }
  // A touch screen has no hover (Tailwind's hover variants need `(hover: hover)`): focus is its pause.
  // Keyboard: the labelled list takes focus (WCAG 2.2.2) and the line stops.
  await expectGroupFocusOutline(page, 0, "Frontend");
  await expect.poll(async () => (await animation(page)).state).toBe("paused");
});

test("[TEC-064] the copy is hidden from assistive technology: one labelled list per group, each pill once", async ({
  page,
}) => {
  await seedPublicStack(fx!, PUBLIC_STACK, MOVING);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openHome(page);
  const section = page.locator("#stack");
  // In the DOM twice, in the accessibility tree once.
  await expect(section.locator('[data-slot="tech-pill"]')).toHaveCount(36);
  await expect(section.getByRole("list")).toHaveCount(3);
  await expect(section.getByRole("listitem")).toHaveCount(18);
  const copy = section.locator('[data-slot="tech-group-copy"]').first();
  await expect(copy).toHaveAttribute("aria-hidden", "true");
  expect(await copy.evaluate((el) => (el as HTMLElement).inert)).toBe(true);
  await expect(section).toMatchAriaSnapshot(`
    - list "Frontend":
      - listitem: Next.js
      - listitem: React
      - listitem: TypeScript
      - listitem: Tailwind CSS
      - listitem: shadcn/ui
      - listitem: Redux
      - listitem: Zustand
  `);
});

test("[TEC-064] under prefers-reduced-motion the line stops, the copy leaves the layout and the page equals the drawn wrap (strict)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await seedPublicStack(fx!, PUBLIC_STACK, MOVING);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openHome(page);
  for (const i of [0, 1, 2]) expect((await animation(page, i)).name).toBe("none");
  await expect(page.locator('#stack [data-slot="tech-group-copy"]').first()).toBeHidden();
  expect(await translateX(page)).toBe(0);
  for (const theme of [light, dark]) {
    await setPageTheme(page, theme.mode, theme.accent);
    await strictSection(page, w, theme);
  }
});
