import { randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { eq } from "drizzle-orm";
import {
  expect,
  test,
  type Browser,
  type BrowserContext,
  type Page,
  type Route,
  type TestInfo,
} from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { githubCardFigma as gf } from "../../src/features/github/components/admin/github-card.figma";
import {
  sectionsDrawnOrder,
  sectionsFigma,
} from "../../src/features/sections/components/sections.figma";
import { settingsFigma } from "../../src/features/site-settings/components/settings.figma";
import { createDb, type Db } from "../../src/server/db/client";
import { homepageLayout, siteSettings, user } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import {
  clearGithubState,
  GITHUB_SENTINEL_TOKEN,
  readGithubRow,
  readGithubUsername,
  setGithubState,
  storeGithubToken,
  tokenStored,
} from "../support/github-fixture";
import { e2eAuthSecret, prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import { applyTheme, type E2eTheme } from "../support/theme";

// The admin GitHub card (GHB-040..GHB-048, GHB-020 e2e part). GitHub state is written by the fixture on the test
// branch; no test stores a token through a route that refreshes. Admin calls that would refresh (a save carrying a
// token, Test connection) are fulfilled in the browser with page.route, so no request ever reaches GitHub.

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";
let db: Db | undefined;
let closeDb: (() => Promise<void>) | undefined;
let owner: TestOwner | undefined;

const PROJECTS = ["desktop-1440", "mobile-390"];
const ip = () => `10.98.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;
const only = (testInfo: TestInfo, name: string) =>
  test.skip(testInfo.project.name !== name, `runs on ${name}`);

const themes: E2eTheme[] = [
  { mode: "light", accent: "green" },
  { mode: "dark", accent: "green" },
  { mode: "light", accent: "violet" },
];
const light = themes[0]!;

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (!PROJECTS.includes(testInfo.project.name)) return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const conn = createDb(testUrl!);
  db = conn.db;
  closeDb = () => conn.pool.end();
  await seed(db);
  const auth = createAuth({
    db,
    secret: e2eAuthSecret,
    baseURL: prodOrigin,
    trustedOrigins: [prodOrigin],
    production: false,
  });
  owner = await createTestOwner(auth);
});

test.afterAll(async () => {
  if (db) {
    await clearGithubState(db);
    if (owner) await db.delete(user).where(eq(user.id, owner.id));
  }
  await closeDb?.();
  await dbLock.release();
});

test.beforeEach(async ({}, testInfo) => {
  test.skip(!PROJECTS.includes(testInfo.project.name), "runs on desktop-1440 and mobile-390");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await clearGithubState(db!);
});

async function signIn(context: BrowserContext) {
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  const signInRes = await context.request.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner!.email, password: owner!.password },
  });
  expect(signInRes.ok()).toBe(true);
  const totpRes = await context.request.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner!.secret) },
  });
  expect(totpRes.ok()).toBe(true);
}

async function openPage(
  browser: Browser,
  path = "/admin/settings#github",
  viewport = { width: 1440, height: 900 },
) {
  const context = await browser.newContext({ viewport });
  await signIn(context);
  const page = await context.newPage();
  await page.goto(`${prodOrigin}${path}`);
  await ready(page);
  return { context, page };
}

const card = (page: Page) => page.locator('[data-slot="settings-card"][data-section="github"]');
const row = (page: Page) => card(page).locator('[data-slot="github-status-row"]');
const badge = (page: Page) => card(page).locator('[data-slot="github-badge"]');
const toastWith = (page: Page, title: string) =>
  page.locator('[data-slot="toast"]').filter({ hasText: title });
const saveButton = (page: Page) => card(page).getByRole("button", { name: "Save GitHub" });
const testButton = (page: Page) => card(page).getByRole("button", { name: "Test connection" });
const tokenInput = (page: Page) => card(page).getByLabel("Access token");
const usernameInput = (page: Page) => card(page).getByLabel("GitHub username");

async function ready(page: Page) {
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expect(card(page)).toBeVisible();
}

/** A GHB-030 body for fulfilled responses. */
function adminView(over: {
  username?: string | null;
  version?: number;
  configured?: boolean;
  ready?: boolean;
}) {
  const ready = over.ready ?? false;
  return {
    username: over.username ?? "alexrivera",
    version: over.version ?? 99,
    token: {
      configured: over.configured ?? true,
      updatedAt: new Date().toISOString(),
      unreadable: false,
    },
    sync: {
      state: ready ? "ready" : "pending",
      fetchedAt: ready ? new Date().toISOString() : null,
      total: ready ? 1045 : null,
      lastError: null,
      rateLimitResetAt: null,
    },
  };
}

async function settingsVersion() {
  const [row] = await db!.select().from(siteSettings).where(eq(siteSettings.id, 1));
  return row!.version;
}

// ----- Figma strict (OD-261) -----

test("[GHB-040] the GitHub card sits after Storage with the sub-nav item and the Storage card's parts (strict Light/Dark/violet, OD-261)", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: "sentinel", snapshot: "ready" });
  const { context, page } = await openPage(browser, "/admin/settings");
  const nav = page.getByRole("navigation", { name: "Settings sections" });
  await expect(nav.getByRole("link")).toHaveText([
    "General",
    "Appearance",
    "SEO & sharing",
    "Contact form",
    "Account & security",
    "Storage",
    "GitHub",
  ]);
  await expect(nav.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "#github");
  const ids = await page
    .locator('[data-slot="settings-card"]')
    .evaluateAll((cards) => cards.map((c) => c.id));
  expect(ids.indexOf("github")).toBe(ids.indexOf("storage") + 1);
  await expect(card(page).locator("h2")).toHaveText("GitHub");

  // Footer buttons in their drawn state: Save enabled needs an unsaved edit.
  await usernameInput(page).fill("alexrivera2");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    if ((await usernameInput(page).inputValue()) !== "alexrivera2")
      await usernameInput(page).fill("alexrivera2");
    await expectMatchesFigma(card(page), gf.card, theme);
    await expectMatchesFigma(
      card(page).locator('[data-slot="settings-card-header"]'),
      gf.header,
      theme,
    );
    await expectMatchesFigma(
      card(page).locator('[data-slot="settings-card-header"] h2'),
      settingsFigma.title,
      theme,
    );
    await expectMatchesFigma(
      card(page).locator('[data-slot="settings-card-body"]'),
      gf.body,
      theme,
    );
    await expectMatchesFigma(row(page), gf.connection, theme);
    await expectMatchesFigma(
      card(page).locator('[data-slot="github-status-title"]'),
      gf.connectionTitle,
      theme,
    );
    await expectMatchesFigma(
      card(page).locator('[data-slot="github-status-meta"]'),
      gf.connectionMeta,
      theme,
    );
    await expectMatchesFigma(badge(page), gf.badgeConnected, theme);
    await expectMatchesFigma(
      card(page).locator('[data-slot="settings-card-footer"]'),
      gf.footer,
      theme,
    );
    await expectMatchesFigma(testButton(page), { ...gf.testButton, opacity: 0.5 }, theme);
    await expectMatchesFigma(saveButton(page), gf.saveButton, theme);
  }
  await applyTheme(page, light);
  await context.close();
});

test("[GHB-041] the connection row: Connected, Not configured and Connection failed from the stored state (strict Light/Dark/violet)", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: "sentinel", snapshot: "ready" });
  const { context, page } = await openPage(browser);
  await expect(row(page)).toContainText("@alexrivera");
  await expect(row(page)).toContainText("Synced 2 hours ago");
  await expect(badge(page)).toHaveText("Connected");

  await setGithubState(db!, { username: "alexrivera", token: null, snapshot: "ready" });
  await page.reload();
  await ready(page);
  await expect(badge(page)).toHaveText("Not configured");
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(badge(page), gf.badgeMuted, theme);
  }
  await applyTheme(page, light);
  await ready(page);

  await setGithubState(db!, { username: null, token: null, snapshot: null });
  await page.reload();
  await ready(page);
  await expect(row(page)).toContainText("No username saved");
  await expect(row(page)).toContainText("Not synced yet");
  await expect(badge(page)).toHaveText("Not configured");

  await setGithubState(db!, { username: "alexrivera", token: "sentinel", snapshot: "failed" });
  await page.reload();
  await ready(page);
  await expect(badge(page)).toHaveText("Connection failed");
  await expect(row(page)).toContainText(
    "GitHub rejected the token. It may have expired or been revoked.",
  );
  for (const theme of themes) {
    await applyTheme(page, theme);
    await ready(page);
    await expectMatchesFigma(badge(page), gf.badgeFailed, theme);
  }
  await applyTheme(page, light);
  await ready(page);
  await context.close();
});

// ----- Fields -----

test("[GHB-042] a pasted profile URL or @handle is reduced; an invalid handle shows the message on blur and on save", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  const { context, page } = await openPage(browser);
  const input = usernameInput(page);
  await expect(card(page).locator('[data-slot="input-leading-text"]')).toHaveText("@");
  await expect(input).toHaveAccessibleDescription("Your public profile handle, e.g. alexrivera.");
  for (const pasted of ["https://github.com/alexrivera/", "@alexrivera"]) {
    await input.fill("");
    await input.focus();
    await page.evaluate((text) => {
      const target = document.activeElement as HTMLInputElement;
      const data = new DataTransfer();
      data.setData("text", text);
      target.dispatchEvent(
        new ClipboardEvent("paste", { clipboardData: data, bubbles: true, cancelable: true }),
      );
    }, pasted);
    await expect(input).toHaveValue("alexrivera");
  }
  await input.fill("https://github.com/alex-rivera");
  await input.blur();
  await expect(input).toHaveValue("alex-rivera");
  await input.fill("not a handle");
  await input.blur();
  await expect(card(page).getByText("Not a valid GitHub username")).toBeVisible();
  await expect(input).toHaveAttribute("aria-invalid", "true");
  await expect(saveButton(page)).toBeDisabled();
  await context.close();
});

test("[GHB-043] the token is write-only: never prefilled, a saved token shows the mask with Replace and Remove; Remove confirms and keeps the snapshot; an unreadable token asks to re-enter it", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  // Not configured: an empty password input.
  const { context, page } = await openPage(browser);
  const input = tokenInput(page);
  await expect(input).toHaveAttribute("type", "password");
  await expect(input).toHaveAttribute("autocomplete", "off");
  await expect(input).toHaveAttribute("spellcheck", "false");
  await expect(input).toHaveValue("");
  await expect(card(page)).toContainText(
    "Stored encrypted. Create a fine-grained token with public read-only access; never paste your gh CLI token.",
  );
  await expect(card(page)).toContainText(
    "Private contributions show only if you turn them on in your GitHub profile.",
  );
  const link = card(page).getByRole("link", { name: "Create a fine-grained token on GitHub" });
  await expect(link).toHaveAttribute(
    "href",
    "https://github.com/settings/personal-access-tokens/new",
  );
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");
  await expect(card(page)).toContainText(
    '"Public repositories (read-only)", no permissions needed.',
  );

  // Configured: the mask (not the value) with Replace and Remove.
  await setGithubState(db!, { username: "alexrivera", token: "sentinel", snapshot: "ready" });
  await page.reload();
  await ready(page);
  const mask = card(page).getByRole("img", { name: "Token saved" });
  await expect(mask).toBeVisible();
  await expect(card(page).locator('input[name="githubToken"]')).toHaveCount(0);
  expect(await page.content()).not.toContain(GITHUB_SENTINEL_TOKEN);
  await card(page).getByRole("button", { name: "Replace" }).click();
  await expect(tokenInput(page)).toBeFocused();
  await expect(tokenInput(page)).toHaveValue("");
  await card(page).getByRole("button", { name: "Cancel" }).click();
  await expect(mask).toBeVisible();

  // Remove: the confirm dialog, then the real DELETE (no refresh); the snapshot stays.
  await card(page).getByRole("button", { name: "Remove" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Remove the GitHub token?");
  await expect(dialog).toContainText("The heatmap keeps the last synced data.");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  expect(await tokenStored(db!)).toBe(true);
  await card(page).getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove token" }).click();
  await expect(toastWith(page, "GitHub token removed")).toBeVisible();
  await expect(badge(page)).toHaveText("Not configured");
  await expect(tokenInput(page)).toHaveValue("");
  expect(await tokenStored(db!)).toBe(false);
  expect((await readGithubRow(db!))?.total).toBe(1045);

  // Unreadable (another key material): the re-enter state and Not configured.
  await setGithubState(db!, { username: "alexrivera", token: "unreadable", snapshot: "ready" });
  await page.reload();
  await ready(page);
  await expect(tokenInput(page)).toHaveAttribute("aria-invalid", "true");
  await expect(card(page).getByText("Re-enter the token.")).toBeVisible();
  await expect(badge(page)).toHaveText("Not configured");
  await expect(testButton(page)).toBeDisabled();
  await context.close();
});

// ----- Save -----

test("[GHB-044] a username-only save goes through the real route (no token: no GitHub request) and keeps the settings version in step", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  const { context, page } = await openPage(browser);
  const before = await settingsVersion();
  await expect(saveButton(page)).toBeDisabled();
  await usernameInput(page).fill("octocat");
  await expect(saveButton(page)).toBeEnabled();
  const put = page.waitForResponse(
    (r) => r.url().endsWith("/api/admin/github") && r.request().method() === "PUT",
  );
  await saveButton(page).click();
  const body = await (await put).json();
  expect(body.refresh).toEqual({ ok: false, code: "not_configured", warnings: [] });
  await expect(toastWith(page, "GitHub saved")).toBeVisible();
  await expect(row(page)).toContainText("@octocat");
  await expect(badge(page)).toHaveText("Not configured");
  await expect(saveButton(page)).toBeDisabled();
  expect(await readGithubUsername(db!)).toBe("octocat");
  expect(await settingsVersion()).toBe(before + 1);
  // The General card saves next with the version the GitHub save settled (no spurious 409).
  const general = page.locator('[data-slot="settings-card"][data-section="general"]');
  const title = general.getByLabel("Site title");
  await title.fill(`${await title.inputValue()} x`);
  await general.getByRole("button", { name: "Save general" }).click();
  await expect(toastWith(page, "General settings saved")).toBeVisible();
  expect(await settingsVersion()).toBe(before + 2);
  // A trailing space is not an edit: the card stays clean.
  await usernameInput(page).fill("octocat ");
  await expect(saveButton(page)).toBeDisabled();
  await context.close();
});

test("[GHB-044] a save carrying a token (fulfilled with page.route) shows the mask and the refresh result; a 409 keeps the input; the unsaved guard holds while dirty", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: null, snapshot: null });
  const { context, page } = await openPage(browser);
  const typed = "github_pat_E2E_TYPED_0123456789abcdefghij";
  let sentBody: unknown = null;

  // 409 first: nothing changes and the input is kept.
  await page.route(`${prodOrigin}/api/admin/github`, async (route: Route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    await route.fulfill({
      status: 409,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "version_conflict", message: "Stale version" } }),
    });
  });
  await tokenInput(page).fill(typed);
  await page.getByRole("link", { name: "Overview" }).first().click();
  await expect(page.getByRole("dialog").filter({ hasText: "Leave without saving?" })).toBeVisible();
  await page.keyboard.press("Escape");
  await saveButton(page).click();
  await expect(toastWith(page, "changed in another tab")).toBeVisible();
  await expect(tokenInput(page)).toHaveValue(typed);
  await page.unroute(`${prodOrigin}/api/admin/github`);

  // The token save: answered in the browser, so the server never refreshes.
  await page.route(`${prodOrigin}/api/admin/github`, async (route: Route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    sentBody = route.request().postDataJSON();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...adminView({ username: "alexrivera", configured: true, ready: true }),
        refresh: { ok: true, warnings: ["broad_scopes"] },
      }),
    });
  });
  await saveButton(page).click();
  await expect(toastWith(page, "GitHub saved")).toBeVisible();
  await expect(
    toastWith(
      page,
      "This token has write or admin scopes. Replace it with a fine-grained read-only token.",
    ),
  ).toBeVisible();
  expect(sentBody).toMatchObject({ username: "alexrivera", token: typed });
  await expect(card(page).getByRole("img", { name: "Token saved" })).toBeVisible();
  await expect(badge(page)).toHaveText("Connected");
  await expect(saveButton(page)).toBeDisabled();
  // Nothing was stored by the fulfilled save.
  expect(await tokenStored(db!)).toBe(false);
  await context.close();
});

test("[GHB-022] after a successful save the typed token is gone from the input, the DOM, the URL and browser storage", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: null, snapshot: null });
  const { context, page } = await openPage(browser);
  const typed = "github_pat_E2E_CLEARED_0123456789abcdefgh";
  await page.route(`${prodOrigin}/api/admin/github`, async (route: Route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...adminView({ username: "alexrivera", configured: true, ready: true }),
        refresh: { ok: true, warnings: [] },
      }),
    });
  });
  await tokenInput(page).fill(typed);
  await saveButton(page).click();
  await expect(toastWith(page, "GitHub saved")).toBeVisible();
  await expect(card(page).locator('input[name="githubToken"]')).toHaveCount(0);
  expect(await page.content()).not.toContain(typed);
  expect(page.url()).not.toContain(typed);
  const stored = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }));
  expect(stored).not.toContain(typed);
  // Replace opens an empty input: the old value is not kept anywhere in the card's state.
  await card(page).getByRole("button", { name: "Replace" }).click();
  await expect(tokenInput(page)).toHaveValue("");
  await context.close();
});

test("[GHB-044] Retry after a failed save resubmits the current state: the re-read version, and no token that already landed", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: null, snapshot: null });
  const { context, page } = await openPage(browser);
  const before = await settingsVersion();
  const typed = "github_pat_E2E_RETRY_0123456789abcdefghij";
  const bodies: Record<string, unknown>[] = [];
  await page.route(`${prodOrigin}/api/admin/github`, async (route: Route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    bodies.push(route.request().postDataJSON());
    if (bodies.length === 1) {
      // A partial commit, then a crash: another write moved the version and the token landed in the store.
      await db!
        .update(siteSettings)
        .set({ version: before + 1 })
        .where(eq(siteSettings.id, 1));
      await storeGithubToken(db!, typed);
      await route.fulfill({
        status: 500,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "internal_error", message: "Something failed" } }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...adminView({ username: "octocat", version: before + 2, configured: true, ready: true }),
        refresh: { ok: true, warnings: [] },
      }),
    });
  });
  await usernameInput(page).fill("octocat");
  await tokenInput(page).fill(typed);
  await saveButton(page).click();
  const failed = toastWith(page, "Couldn't save changes");
  await expect(failed).toBeVisible();
  // The card re-read the status: the token landed, so the input is gone and the mask shows.
  await expect(card(page).getByRole("img", { name: "Token saved" })).toBeVisible();
  await failed.getByRole("button", { name: "Retry" }).click();
  await expect(toastWith(page, "GitHub saved")).toBeVisible();
  expect(bodies).toHaveLength(2);
  expect(bodies[0]).toMatchObject({ username: "octocat", token: typed, version: before });
  expect(bodies[1]).toEqual({ username: "octocat", version: before + 1 });
  expect(JSON.stringify(bodies[1])).not.toContain(typed);
  await context.close();
});

test("[GHB-044] Retry after a partial commit that left the card clean re-reads the status and says it is saved", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: null, snapshot: null });
  const { context, page } = await openPage(browser);
  const typed = "github_pat_E2E_RETRY_CLEAN_0123456789abcdef";
  let puts = 0;
  await page.route(`${prodOrigin}/api/admin/github`, async (route: Route) => {
    if (route.request().method() !== "PUT") return route.fallback();
    puts += 1;
    // Everything landed (the username and the token), then the answer failed.
    await db!.update(siteSettings).set({ githubUsername: "octocat" }).where(eq(siteSettings.id, 1));
    await storeGithubToken(db!, typed);
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      body: JSON.stringify({ error: { code: "internal_error", message: "Something failed" } }),
    });
  });
  await usernameInput(page).fill("octocat");
  await tokenInput(page).fill(typed);
  await saveButton(page).click();
  const failed = toastWith(page, "Couldn't save changes");
  await expect(failed).toBeVisible();
  await expect(card(page).getByRole("img", { name: "Token saved" })).toBeVisible();
  // The re-read made the card clean: nothing is left to send.
  await expect(saveButton(page)).toBeDisabled();
  await failed.getByRole("button", { name: "Retry" }).click();
  // Retry is never silent: it re-reads the status and says the settings are saved, without another PUT.
  await expect(toastWith(page, "GitHub is already saved")).toBeVisible();
  expect(puts).toBe(1);
  await expect(usernameInput(page)).toHaveValue("octocat");
  await context.close();
});

// ----- Test connection -----

test("[GHB-045] Test connection: disabled while dirty or unconfigured; each answer (fulfilled with page.route) shows its sentence", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  const { context, page } = await openPage(browser);
  await expect(testButton(page)).toBeDisabled();
  await setGithubState(db!, { username: "alexrivera", token: "sentinel", snapshot: "ready" });
  await page.reload();
  await ready(page);
  await expect(testButton(page)).toBeEnabled();
  await usernameInput(page).fill("someone-else");
  await expect(testButton(page)).toBeDisabled();
  await usernameInput(page).fill("alexrivera");
  await expect(testButton(page)).toBeEnabled();

  let answer: { status?: number; body: unknown } = { body: null };
  let calls = 0;
  await page.route(`${prodOrigin}/api/admin/github/test`, async (route: Route) => {
    calls += 1;
    await route.fulfill({
      status: answer.status ?? 200,
      contentType: "application/json",
      body: JSON.stringify(answer.body),
    });
  });

  answer = {
    body: { ok: true, total: 1045, fetchedAt: new Date().toISOString(), warnings: [] },
  };
  await testButton(page).click();
  await expect(toastWith(page, "Connected · 1045 contributions in the last year")).toBeVisible();
  await expect(badge(page)).toHaveText("Connected");

  const failures: [string, string][] = [
    ["bad_credentials", "GitHub rejected the token. It may have expired or been revoked."],
    ["user_not_found", "No GitHub user with that username."],
    ["forbidden", "The token is not allowed to read this profile."],
    ["github_unavailable", "Couldn't reach GitHub. Try again in a moment."],
    ["network", "Couldn't reach GitHub. Try again in a moment."],
    ["bad_response", "Couldn't reach GitHub. Try again in a moment."],
  ];
  for (const [code, sentence] of failures) {
    answer = { body: { ok: false, code } };
    await testButton(page).click();
    await expect(
      page
        .locator('[data-slot="toast"]')
        .filter({ hasText: "Connection failed" })
        .filter({ hasText: sentence })
        .last(),
    ).toBeVisible();
    await expect(badge(page)).toHaveText("Connection failed");
    await expect(row(page)).toContainText(sentence);
  }
  answer = { body: { ok: false, code: "rate_limited", retryAfter: 600 } };
  await testButton(page).click();
  await expect(
    page
      .locator('[data-slot="toast"]')
      .filter({
        hasText: /GitHub is rate-limiting requests\. Try again after \d{1,2}:\d{2} [AP]M\./,
      })
      .last(),
  ).toBeVisible();
  answer = { body: { ok: false, code: "token_unreadable" } };
  await testButton(page).click();
  await expect(card(page).getByText("Re-enter the token.").first()).toBeVisible();
  await expect(badge(page)).toHaveText("Not configured");
  await page.reload();
  await ready(page);
  answer = {
    body: {
      ok: true,
      total: 1,
      fetchedAt: new Date().toISOString(),
      warnings: ["not_fine_grained"],
    },
  };
  await testButton(page).click();
  await expect(toastWith(page, "Connected · 1 contribution in the last year")).toBeVisible();
  await expect(toastWith(page, "This is not a fine-grained token.")).toBeVisible();
  answer = { status: 429, body: { error: { code: "rate_limited", message: "Too many" } } };
  await testButton(page).click();
  await expect(toastWith(page, "Too many attempts.")).toBeVisible();
  expect(calls).toBe(11);
  await context.close();
});

// ----- Secrecy, 390, accessibility -----

test("[GHB-045] the rate-limit reset time in the connection row is the viewer's clock time, not the server's", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, {
    username: "alexrivera",
    token: "sentinel",
    snapshot: "rate_limited",
  });
  const zone = "Pacific/Chatham";
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    timezoneId: zone,
  });
  await signIn(context);
  const page = await context.newPage();
  const html = await (await page.goto(`${prodOrigin}/admin/settings#github`))!.text();
  await ready(page);
  // The server renders no clock time; the browser fills it in its own time zone.
  expect(html).toContain("GitHub is rate-limiting requests. Try again in a moment.");
  const reset = (await readGithubRow(db!))!.rateLimitResetAt!;
  const local = new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    minute: "2-digit",
    timeZone: zone,
  })
    .format(reset)
    .replace(/\s/gu, " ");
  await expect(row(page)).toContainText(
    `GitHub is rate-limiting requests. Try again after ${local}.`,
  );
  await expect(badge(page)).toHaveText("Connection failed");
  await context.close();
});

test("[GHB-020] the stored sentinel token is absent from the settings HTML, every response the page loads and /", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: "sentinel", snapshot: "ready" });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await signIn(context);
  const page = await context.newPage();
  const leaks: string[] = [];
  const reads: Promise<void>[] = [];
  page.on("response", (response) => {
    reads.push(
      (async () => {
        const headers = JSON.stringify(await response.allHeaders());
        let text = "";
        try {
          text = (await response.body()).toString("latin1");
        } catch {
          // Redirects and aborted requests have no body.
        }
        if (`${headers}${text}`.includes(GITHUB_SENTINEL_TOKEN)) leaks.push(response.url());
      })(),
    );
  });
  const html = await (await page.goto(`${prodOrigin}/admin/settings`))!.text();
  await ready(page);
  await page
    .getByRole("navigation", { name: "Settings sections" })
    .getByRole("link", { name: "GitHub" })
    .click();
  await page.waitForLoadState("networkidle");
  const status = await context.request.get(`${prodOrigin}/api/admin/github`);
  await Promise.all(reads);
  expect(html).not.toContain(GITHUB_SENTINEL_TOKEN);
  expect(await page.content()).not.toContain(GITHUB_SENTINEL_TOKEN);
  expect(await status.text()).not.toContain(GITHUB_SENTINEL_TOKEN);
  expect(leaks).toEqual([]);
  const home = await context.request.get(`${prodOrigin}/`);
  expect(await home.text()).not.toContain(GITHUB_SENTINEL_TOKEN);
  await context.close();
});

test("[GHB-046] the Sections row reads 'Synced from @alexrivera · 2 hours ago' (Figma 91:1440, strict Light/Dark/violet, visual Light)", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: null, snapshot: "ready" });
  // The admin rows as drawn in 91:1178 (GitHub row 03 after Experience, with its bottom stroke); the default layout
  // follows the home instead (SEC-003, OD-277). Put back afterwards.
  const [stored] = await db!.select().from(homepageLayout).where(eq(homepageLayout.id, 1));
  await db!
    .update(homepageLayout)
    .set({ sections: sectionsDrawnOrder.map((type) => ({ type, visible: true })) })
    .where(eq(homepageLayout.id, 1));
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  try {
    await signIn(context);
    const page = await context.newPage();
    await page.goto(`${prodOrigin}/admin/sections`);
    const sectionRow = page
      .locator('[data-slot="section-row"][data-section="github"]')
      .filter({ visible: true });
    await expect(sectionRow).toContainText("Synced from @alexrivera · 2 hours ago");
    await expect(sectionRow.getByRole("link", { name: /Edit/ })).toHaveAttribute(
      "href",
      "/admin/settings",
    );
    for (const theme of themes) {
      await applyTheme(page, theme);
      await expect(sectionRow).toBeVisible();
      // As the Sections spec: the 718x63 row with its bottom stroke, its body 62 high with the drawn padding and gap.
      await expectMatchesFigma(
        sectionRow.locator('[data-slot="section-row-body"]'),
        { ...sectionsFigma.row, border: undefined, height: 62 },
        theme,
      );
      await expectMatchesFigma(
        sectionRow,
        { width: 718, height: 63, radius: 0, border: sectionsFigma.row.border },
        theme,
      );
    }
    await applyTheme(page, light);
    await expect(sectionRow).toBeVisible();
    await expectScreenshotMatchesFigma(sectionRow, "sections-row-github", { iconBudget: 12 });
  } finally {
    await context.close();
    if (stored)
      await db!
        .update(homepageLayout)
        .set({ sections: stored.sections })
        .where(eq(homepageLayout.id, 1));
  }
});

test("[GHB-047] at 390 the card is full width with one column and stacked footer buttons; /admin/settings#github scrolls to it", async ({
  browser,
}, testInfo) => {
  only(testInfo, "mobile-390");
  await setGithubState(db!, { username: "alexrivera", token: "sentinel", snapshot: "ready" });
  const { context, page } = await openPage(browser, "/admin/settings#github", {
    width: 390,
    height: 844,
  });
  await expect(card(page)).toBeInViewport();
  const viewport = 390;
  const box = (await card(page).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    viewport,
  );
  const username = (await usernameInput(page).boundingBox())!;
  const tokenField = (await card(page).getByRole("img", { name: "Token saved" }).boundingBox())!;
  expect(tokenField.y).toBeGreaterThan(username.y + username.height);
  expect(Math.abs(tokenField.x - username.x)).toBeLessThan(40);
  // The footer stacks the buttons as the Storage card's does at this width.
  const storageFooter = page.locator(
    '[data-slot="settings-card"][data-section="storage"] [data-slot="settings-card-footer"]',
  );
  const footer = card(page).locator('[data-slot="settings-card-footer"]');
  const [ghTest, ghSave] = [
    (await testButton(page).boundingBox())!,
    (await saveButton(page).boundingBox())!,
  ];
  const [stTest, stSave] = [
    (await storageFooter.getByRole("button", { name: "Test connection" }).boundingBox())!,
    (await storageFooter.getByRole("button", { name: "Save storage" }).boundingBox())!,
  ];
  expect(ghSave.y > ghTest.y + 1).toBe(stSave.y > stTest.y + 1);
  expect((await footer.boundingBox())!.width).toBeCloseTo(
    (await storageFooter.boundingBox())!.width,
    0,
  );
  await context.close();
});

test("[GHB-048] labels and helpers are linked, the mask reads Token saved, buttons are reachable by Tab, axe clean in Light and Dark", async ({
  browser,
}, testInfo) => {
  only(testInfo, "desktop-1440");
  await setGithubState(db!, { username: "alexrivera", token: "sentinel", snapshot: "ready" });
  const { context, page } = await openPage(browser);
  await expect(usernameInput(page)).toHaveAccessibleDescription(
    "Your public profile handle, e.g. alexrivera.",
  );
  const group = card(page).getByRole("group", { name: "Access token" });
  await expect(group).toHaveAccessibleDescription(/Stored encrypted\..*Private contributions/);
  await expect(card(page).getByRole("img", { name: "Token saved" })).toBeVisible();
  // Tab order reaches the field actions and the footer buttons.
  await usernameInput(page).focus();
  const reached: string[] = [];
  for (let i = 0; i < 6; i += 1) {
    await page.keyboard.press("Tab");
    reached.push(await page.evaluate(() => document.activeElement?.textContent?.trim() ?? ""));
  }
  expect(reached).toEqual(expect.arrayContaining(["Replace", "Remove", "Test connection"]));
  // Focus never falls to the page: Cancel returns it to Replace, a confirmed Remove moves it to the empty input.
  await card(page).getByRole("button", { name: "Replace" }).click();
  await card(page).getByRole("button", { name: "Cancel" }).click();
  await expect(card(page).getByRole("button", { name: "Replace" })).toBeFocused();
  await card(page).getByRole("button", { name: "Replace" }).click();
  await expect(tokenInput(page)).toHaveAccessibleDescription(
    /^(?=.*Stored encrypted\.)(?=.*Private contributions)(?=.*Public repositories \(read-only\))/,
  );
  for (const theme of themes.slice(0, 2)) {
    await applyTheme(page, theme);
    await ready(page);
    const result = await new AxeBuilder({ page })
      .include('[data-slot="settings-card"][data-section="github"]')
      .analyze();
    expect(result.violations).toEqual([]);
  }
  await applyTheme(page, light);
  await ready(page);
  await card(page).getByRole("button", { name: "Remove" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove token" }).click();
  await expect(toastWith(page, "GitHub token removed")).toBeVisible();
  await expect(tokenInput(page)).toBeFocused();
  await context.close();
});
