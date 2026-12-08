import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import { openFixture, type PublicFixture } from "../support/experience-public";
import {
  clearPublicPages,
  contentFields,
  saveFooter,
  savePage,
  seedPublicPages,
  setSectionVisible,
} from "../support/pages-public";
import { PUBLIC_FOOTER } from "../fixtures/pages/public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";

/*
 * Publish-then-fetch (PGS-114) against the production server on the test branch: `/` and `/privacy` are loaded first
 * (so stale cached pages exist), then each write goes through the admin API and the pages are reloaded (a bounded
 * loop) until they show it, without a redeploy. Once, at 1440.
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

/** The footer's copyright year: the current UTC year at render (PGS-065). */
const YEAR = new Date().getUTCFullYear();
const once = (info: TestInfo) =>
  test.skip(info.project.name !== "desktop-1440", "data rule, once at 1440");

test.beforeAll(async ({ playwright }, info) => {
  if (info.project.name !== "desktop-1440") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  await dbLock.acquire();
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) {
    await setSectionVisible(fx.api, "education", true).catch(() => {});
    await clearPublicPages(fx).catch(() => {});
    await fx.close();
    await dbLock.release();
  }
});

/** Reloads `path` until `read` answers `expected` (bounded: a skipped revalidation keeps the old page and fails). */
async function reloadUntil<T>(page: Page, path: string, read: () => Promise<T>, expected: T) {
  await expect
    .poll(
      async () => {
        await page.goto(`${prodOrigin}${path}`);
        return read();
      },
      { timeout: 20_000, intervals: [250, 500, 1_000] },
    )
    .toEqual(expected);
}

const footerLinks = (page: Page) =>
  page.getByRole("navigation", { name: "Footer" }).getByRole("link").allTextContents();
/** The legal link labels, without the visually hidden "(opens in a new tab)" of the external License link. */
const legalLinks = async (page: Page) =>
  (await page.getByRole("navigation", { name: "Legal" }).getByRole("link").allTextContents()).map(
    (t) => t.replace("(opens in a new tab)", "").trim(),
  );
const copyright = (page: Page) =>
  page.locator('[data-slot="site-footer-copyright"]').first().textContent();
const bodyHas = (page: Page, text: string) => async () =>
  (await page.locator("main").textContent())?.includes(text) ?? false;

test("[PGS-114] a body edit, a Terms hide, a footer copyright change and a section hide reach / and /privacy without a redeploy", async ({
  page,
}, info) => {
  once(info);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicPages(fx!);
  const { api } = fx!;

  // Loaded first: these renders are cached before any write.
  const home = await page.context().newPage();
  await home.goto(`${prodOrigin}/`);
  await page.goto(`${prodOrigin}/privacy`);
  expect(await legalLinks(page)).toContain("Terms");
  expect(await footerLinks(home)).toContain("Education");
  const beforeCopyright = await copyright(page);
  expect(beforeCopyright).toBe(`© ${YEAR} Alex Rivera.`);

  // 1. A body edit on Privacy.
  const marker = `Updated policy paragraph ${Date.now()}.`;
  await savePage(api, "privacy", (p) => ({
    ...contentFields(p),
    body: {
      type: "doc",
      content: [
        { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Changes" }] },
        { type: "paragraph", content: [{ type: "text", text: marker }] },
      ],
    },
  }));
  await reloadUntil(page, "/privacy", bodyHas(page, marker), true);

  // 2. Terms hidden: its footer link leaves both pages, /terms answers 404.
  await savePage(api, "terms", (p) => ({ ...contentFields(p), visible: false }));
  await reloadUntil(page, "/privacy", () => legalLinks(page), ["License", "Privacy Policy"]);
  await reloadUntil(home, "/", () => legalLinks(home), ["License", "Privacy Policy"]);
  const terms = await page.request.get(`${prodOrigin}/terms`);
  expect(terms.status()).toBe(404);

  // 3. The footer copyright changes on both pages.
  await saveFooter(api, { ...PUBLIC_FOOTER, copyrightHolder: "Rivera Studio" });
  await reloadUntil(page, "/privacy", () => copyright(page), `© ${YEAR} Rivera Studio.`);
  await reloadUntil(home, "/", () => copyright(home), `© ${YEAR} Rivera Studio.`);

  // 4. A homepage section hidden: its footer menu link leaves both pages.
  await setSectionVisible(api, "education", false);
  await reloadUntil(home, "/", async () => (await footerLinks(home)).includes("Education"), false);
  await reloadUntil(
    page,
    "/privacy",
    async () => (await footerLinks(page)).includes("Education"),
    false,
  );
  await home.close();
});

test("[PGS-100] /sitemap.xml lists the public, indexed pages and drops a page once it is hidden", async ({
  page,
}, info) => {
  once(info);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicPages(fx!);
  const { api } = fx!;
  const locs = async () => {
    const res = await page.request.get(`${prodOrigin}/sitemap.xml`);
    expect(res.status()).toBe(200);
    return [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)]
      .map((m) => new URL(m[1]!).pathname)
      .filter((p) => ["/about", "/privacy", "/terms"].includes(p))
      .sort();
  };
  // The sample Privacy page is not "In Google": About and Terms only.
  expect(await locs()).toEqual(["/about", "/terms"]);
  await savePage(api, "terms", (p) => ({ ...contentFields(p), visible: false }));
  await expect.poll(locs, { timeout: 20_000 }).toEqual(["/about"]);
  const body = await (await page.request.get(`${prodOrigin}/sitemap.xml`)).text();
  expect(body).not.toContain("/admin");
  expect(body).not.toContain("_not-found");
});
