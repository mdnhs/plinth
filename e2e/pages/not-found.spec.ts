import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  adminNotFoundFigma,
  notFoundFigma,
  notFoundOffsets,
} from "../../src/features/pages/components/public/not-found.figma";
import type { Width } from "../../src/features/pages/components/public/site-footer.figma";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { DRAWN_NOT_FOUND } from "../fixtures/pages/public";
import { e2eDbLock } from "../support/db-lock";
import {
  openFixture,
  serveE2eMedia,
  setPageTheme,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import {
  clearPublicPages,
  footerParts,
  saveNotFoundCopy,
  seedPublicPages,
  stripeBoxMasks,
} from "../support/pages-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * The public 404 and the not-found behaviour of every route group (PGS-070, PGS-071, PGS-073, PGS-075) against the
 * production server on the test branch: the Figma 404 row at the four widths (strict and pixel layers), the real 404
 * status of unmatched URLs and the proxy's not-found rewrites, the copy from the admin data, the other route groups
 * unchanged and the admin 404 inside the shell.
 */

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
const once = (info: TestInfo) => test.skip(widthOf(info) !== 1440, "data rule, once at 1440");
const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };

test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  await dbLock.acquire();
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) {
    await clearPublicPages(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});

test.beforeEach(() => {
  test.skip(!!notReady, notReady);
});

// The API's per-client budget (120 requests a minute) does not allow a full seed per test: tests that change the
// data mark the fixture dirty, and the next test seeds again.
let dirty = true;
async function fresh() {
  if (!dirty) return;
  await seedPublicPages(fx!);
  dirty = false;
}
/** Marks the fixture changed by this test (the next test seeds again). */
const changes = () => {
  dirty = true;
};

const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);

async function open404(page: Page, path = "/nope") {
  await serveE2eMedia(page);
  const res = await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  return res;
}

async function strict404(page: Page, w: Width, theme: E2eTheme) {
  if (theme.mode !== "light" || theme.accent !== "green")
    await setPageTheme(page, theme.mode, theme.accent);
  const f = notFoundFigma(w);
  await expectMatchesFigma(slot(page, "not-found-row"), f.row, theme);
  await expectMatchesFigma(slot(page, "not-found-inner"), f.inner, theme);
  await expectMatchesFigma(slot(page, "not-found-numeral"), f.numeral, theme);
  await expectMatchesFigma(slot(page, "not-found-title"), f.title, theme);
  await expectMatchesFigma(slot(page, "not-found-message"), f.body, theme);
  await expectMatchesFigma(slot(page, "not-found-actions"), f.actions, theme);
  await expectMatchesFigma(slot(page, "not-found-home"), f.backHome, theme);
  // The numeral's gradient starts at `foreground` (OD-218), so it follows Dark.
  const image = await slot(page, "not-found-numeral").evaluate(
    (el) => getComputedStyle(el).backgroundImage,
  );
  const foreground = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.className = "text-foreground";
    document.body.append(probe);
    const value = getComputedStyle(probe).color;
    probe.remove();
    return value;
  });
  expect(image).toContain("linear-gradient");
  expect(image.replace(/\s/g, "")).toContain(foreground.replace(/\s/g, ""));
}

test("[PGS-070] the 404 row matches Figma at each width (strict layer, Light) with the drawn offsets", async ({
  page,
}, info) => {
  await fresh();
  const res = await open404(page);
  expect(res!.status()).toBe(404);
  const w = widthOf(info);
  await strict404(page, w, light);
  const inner = (await slot(page, "not-found-inner").boundingBox())!;
  const at = notFoundOffsets(w);
  for (const [name, y] of [
    ["not-found-numeral", at.numeral],
    ["not-found-title", at.title],
    ["not-found-message", at.body],
    ["not-found-actions", at.actions],
  ] as const) {
    const box = (await slot(page, name).boundingBox())!;
    expect(box.y - inner.y, name).toBeCloseTo(y, 0);
    // Centred in the column.
    expect(box.x - inner.x + box.width / 2, name).toBeCloseTo(inner.width / 2, 0);
  }
  // A hatch divider and the footer follow the row.
  await expect(footerParts(page).footer).toHaveCount(1);
});

test("[PGS-070] the 404 row passes the strict layer in Dark and the violet accent", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "Dark and violet at 1440 and 390");
  await fresh();
  await open404(page);
  await strict404(page, w, dark);
  await strict404(page, w, violet);
});

test("[PGS-070] the 404 row matches the Figma pixels (actions masked: no Contact me without the contact lane)", async ({
  page,
}, info) => {
  await fresh();
  await open404(page);
  const w = widthOf(info);
  // Figma draws Back home and Contact me (261x52, centred); without a contact link Back home is centred alone, so
  // the drawn actions box is masked and Back home is checked by the strict layer.
  await page.evaluate(
    ({ top }) => {
      const inner = document
        .querySelector('[data-slot="not-found-inner"]')!
        .getBoundingClientRect();
      const mask = document.createElement("div");
      mask.dataset.e2e = "not-found-actions-mask";
      Object.assign(mask.style, {
        position: "absolute",
        left: `${inner.left + inner.width / 2 - 130.5 + window.scrollX}px`,
        top: `${inner.top + top + window.scrollY}px`,
        width: "261px",
        height: "52px",
        opacity: "0",
        pointerEvents: "none",
      });
      document.body.append(mask);
    },
    { top: notFoundOffsets(w).actions },
  );
  await expectScreenshotMatchesFigma(slot(page, "not-found-row"), "pages-not-found-row", {
    maskElements: [
      page.locator('[data-e2e="not-found-actions-mask"]'),
      ...(await stripeBoxMasks(page)),
    ],
  });
});

test("[PGS-070] unmatched URLs and the Experience and Projects not-found rewrites answer HTTP 404 with the drawn page", async ({
  page,
}, info) => {
  once(info);
  await fresh();
  for (const path of ["/nope", "/experience/unknown-slug", "/projects/unknown-slug", "/a/b/c"]) {
    const res = await open404(page, path);
    expect(res!.status(), path).toBe(404);
    await expect(page.getByRole("heading", { level: 1 }), path).toHaveText(DRAWN_NOT_FOUND.title);
    await expect(slot(page, "not-found-message"), path).toHaveText(DRAWN_NOT_FOUND.message);
    await expect(page.getByRole("link", { name: "Back home" }), path).toHaveAttribute("href", "/");
    await expect(slot(page, "home-top-bar"), path).toHaveCount(1);
    await expect(footerParts(page).footer, path).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]'), path).toHaveAttribute("content", /noindex/);
    await expect(page, path).toHaveTitle(/^Page not found/);
  }
});

test("[PGS-071] the numeral is decorative, the title is the one h1, and the copy follows the admin data", async ({
  page,
}, info) => {
  once(info);
  await fresh();
  changes();
  await open404(page);
  await expect(slot(page, "not-found-numeral")).toHaveAttribute("aria-hidden", "true");
  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await saveNotFoundCopy(fx!.api, "Nothing lives here.", "Try the home page instead.");
  await expect(async () => {
    await page.goto("/nope-copy");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Nothing lives here.");
    await expect(slot(page, "not-found-message")).toHaveText("Try the home page instead.");
  }).toPass({ timeout: 30_000 });
  // Empty fields fall back to the drawn copy.
  await saveNotFoundCopy(fx!.api, "", "");
  await expect(async () => {
    await page.goto("/nope-copy-2");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(DRAWN_NOT_FOUND.title);
  }).toPass({ timeout: 30_000 });
});

test("[PGS-064] without a contact link provider the 404 shows Back home alone, centred", async ({
  page,
}, info) => {
  once(info);
  await fresh();
  await open404(page);
  await expect(page.getByRole("link", { name: "Contact me" })).toHaveCount(0);
  const actions = (await slot(page, "not-found-actions").boundingBox())!;
  const home = (await slot(page, "not-found-home").boundingBox())!;
  expect(home.x + home.width / 2).toBeCloseTo(actions.x + actions.width / 2, 0);
});

test("[PGS-073] the API, dev and signed-out admin route groups keep their own not-found behaviour", async ({
  request,
}, info) => {
  once(info);
  const api = await request.get(`${prodOrigin}/api/nope`);
  expect(api.status()).toBe(404);
  expect(api.headers()["content-type"]).toContain("application/json");
  const dev = await request.get(`${prodOrigin}/dev/components`);
  expect(dev.status()).toBe(404);
  expect(await dev.text()).not.toContain("Component gallery");
  const admin = await request.get(`${prodOrigin}/admin/nope`, { maxRedirects: 0 });
  expect(admin.status()).toBe(307);
  expect(admin.headers().location).toContain("/admin/sign-in");
});

test("[PGS-075] an unknown admin path renders the admin 404 inside the shell (status: the documented gap)", async ({
  browser,
}, info) => {
  once(info);
  const context = await browser.newContext({ storageState: await fx!.api.storageState() });
  const page = await context.newPage();
  const res = await page.goto(`${prodOrigin}/admin/nope`);
  // Known gap (docs/architecture.md "Admin 404"): the shell streams before the page's notFound(), and a proxy rewrite
  // cannot carry a status, so the admin 404 answers 200. It is never indexed: admin responses carry X-Robots-Tag.
  expect(res!.headers()["x-robots-tag"]).toContain("noindex");
  const stage = slot(page, "admin-not-found");
  await expect(stage.getByText("Page not found")).toBeVisible();
  await expect(stage.getByText("This admin page doesn't exist or was moved.")).toBeVisible();
  await expect(stage.getByRole("link", { name: "Back to Overview" })).toHaveAttribute(
    "href",
    "/admin",
  );
  await expect(
    page.getByRole("navigation", { name: "Sidebar" }).or(page.locator("aside")),
  ).not.toHaveCount(0);
  await expect(page.getByText("Not found", { exact: true }).first()).toBeVisible();
  for (const theme of [light, dark]) {
    await expectMatchesFigma(stage, adminNotFoundFigma.stage, theme);
    await expectMatchesFigma(
      slot(page, "empty-state-icon").first(),
      adminNotFoundFigma.icon,
      theme,
    );
    await expectMatchesFigma(
      slot(page, "empty-state-title").first(),
      adminNotFoundFigma.title,
      theme,
    );
    await expectMatchesFigma(
      slot(page, "empty-state-description").first(),
      adminNotFoundFigma.description,
      theme,
    );
  }
  // A known admin page still answers 200.
  expect((await page.goto(`${prodOrigin}/admin/seo`))!.status()).toBe(200);
  await context.close();
});
