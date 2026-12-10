import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  expect,
  request as playwrightRequest,
  test,
  type APIRequestContext,
  type Browser,
  type TestInfo,
} from "@playwright/test";
import { createAuth } from "../../src/features/auth/server/auth";
import {
  cookiesFrom,
  createTestOwner,
  totp,
  type TestOwner,
} from "../../src/features/auth/testing/owner";
import { createDb } from "../../src/server/db/client";
import { user } from "../../src/server/db/schema";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import type { SiteTheme } from "../../src/shared/lib/theme";
import { devOrigin, e2eAuthSecret, prodOrigin } from "../support/servers";
import { homeOgImageUrl } from "../support/seo";
import { e2eDbLock } from "../support/db-lock";
import { e2eTestDatabaseUrl } from "../support/test-db";

// Theme on the production server (`pnpm build && pnpm start`, run by the viewport projects' webServer against the
// Neon test branch, see playwright.config.ts). The specs change the saved theme through the real admin API, so
// they run once (desktop-1440) and in order; nothing else in the e2e suite asserts the public theme.
test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
let notReady: string | undefined = "not checked";

const onlyOnce = (testInfo: TestInfo) =>
  test.skip(testInfo.project.name !== "desktop-1440", "the production theme checks run once");

const darkToken = /\sclass="(?:[^"]*\s)?dark(?:\s[^"]*)?"/;
const ip = () => `10.77.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

let api: APIRequestContext;
let owner: TestOwner | undefined;
let session = "";
let closeDb: (() => Promise<void>) | undefined;
let deleteOwner: (() => Promise<unknown>) | undefined;

const dbLock = e2eDbLock(testUrl);
test.beforeAll(() => dbLock.acquire());

test.beforeAll(async ({}, testInfo) => {
  if (testInfo.project.name !== "desktop-1440") return;
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  const { db, pool } = createDb(testUrl!);
  closeDb = () => pool.end();
  // Same secret as the server, so the server can decrypt the TOTP secret enrolled here.
  const auth = createAuth({
    db,
    secret: e2eAuthSecret,
    baseURL: prodOrigin,
    trustedOrigins: [prodOrigin],
    production: false,
  });
  owner = await createTestOwner(auth);
  const id = owner.id;
  deleteOwner = () => db.delete(user).where(eq(user.id, id));
  api = await playwrightRequest.newContext({ baseURL: prodOrigin });
  // Sign in over HTTP against the production server itself (its cookies carry the __Secure- prefix).
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  const signIn = await api.post("/api/auth/sign-in/email", {
    headers,
    data: { email: owner.email, password: owner.password },
  });
  expect(signIn.status()).toBe(200);
  let cookie = cookiesFrom(
    new Headers(signIn.headersArray().map((h): [string, string] => [h.name, h.value])),
  );
  const verified = await api.post("/api/auth/two-factor/verify-totp", {
    headers: { ...headers, cookie },
    data: { code: totp(owner.secret) },
  });
  expect(verified.status()).toBe(200);
  cookie = cookiesFrom(
    new Headers(verified.headersArray().map((h): [string, string] => [h.name, h.value])),
    cookie,
  );
  session = cookie;
});

test.afterAll(async () => {
  // Leave the default theme behind: the page specs (hero, admin screens) compare Light/green against Figma.
  if (session) await saveTheme({ mode: "light", accent: "green" });
  await deleteOwner?.();
  await closeDb?.();
  await api?.dispose();
});

test.beforeEach(async ({}, testInfo) => {
  onlyOnce(testInfo);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
});

/** Saves the theme through PATCH /api/admin/settings (which revalidates `site-settings`). */
async function saveTheme(theme: SiteTheme) {
  const headers = { origin: prodOrigin, cookie: session, "x-forwarded-for": ip() };
  const current = await api.get("/api/admin/settings", { headers });
  expect(current.status()).toBe(200);
  const { version } = (await current.json()) as { version: number };
  const res = await api.patch("/api/admin/settings", { headers, data: { version, ...theme } });
  expect(res.status(), await res.text()).toBe(200);
  // Integration (2026-12-08): the revalidated `/` may serve the stale copy once while it regenerates (the merged home
  // page reads more), so wait until the saved theme is in the server HTML before a test reads it.
  await expect(async () => {
    const tag = (await (await api.get(`${prodOrigin}/`)).text()).match(/<html\b[^>]*>/i)?.[0] ?? "";
    expect(tag).toContain(`data-accent="${theme.accent}"`);
    if (theme.mode === "dark") expect(tag).toMatch(darkToken);
    else expect(tag).not.toMatch(darkToken);
  }).toPass({ timeout: 30_000 });
}

/** Raw server HTML of `/` (no JavaScript involved) and its opening <html> tag. */
async function homeHtml(req: APIRequestContext, cookie?: string) {
  const res = await req.get(`${prodOrigin}/`, { headers: cookie ? { cookie } : {} });
  expect(res.status()).toBe(200);
  const body = await res.text();
  const tag = body.match(/<html\b[^>]*>/i)?.[0];
  expect(tag, "server HTML has an <html> tag").toBeDefined();
  return { body, tag: tag! };
}

test("[SET-010] the production build keeps a prerendered static shell for the home route", async () => {
  // The script reads .next (built by the webServer) and exits non-zero when / is dynamic or the public route group
  // reads cookies()/headers().
  const out = execFileSync("node", ["scripts/check-prod-routes.mjs"], { encoding: "utf8" });
  expect(out).toContain("OK: static shell prerendered for /");
});

test("[SET-009] the saved dark/violet theme is in the raw server HTML and renders without JavaScript", async ({
  request,
  browser,
}) => {
  await saveTheme({ mode: "dark", accent: "violet" });
  const { body, tag } = await homeHtml(request);
  expect(tag).toMatch(darkToken);
  expect(tag).toContain('data-accent="violet"');
  // Light and dark are decided by the server: no system-theme script is shipped.
  expect(body).not.toContain('matchMedia("(prefers-color-scheme: dark)")');

  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto(`${prodOrigin}/`);
  await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  await expect(page.locator("html")).toHaveAttribute("data-accent", "violet");
  await context.close();
});

test("[SET-012] a theme saved through PATCH /api/admin/settings shows on the next GET / (read-your-writes on next start)", async ({
  request,
}) => {
  await saveTheme({ mode: "light", accent: "blue" });
  let html = await homeHtml(request);
  expect(html.tag).not.toMatch(darkToken);
  expect(html.tag).toContain('data-accent="blue"');

  await saveTheme({ mode: "dark", accent: "orange" });
  html = await homeHtml(request);
  expect(html.tag).toMatch(darkToken);
  expect(html.tag).toContain('data-accent="orange"');
});

test("[SET-011] override cookies never change the public theme; the dev gallery still honours them", async ({
  request,
}) => {
  await saveTheme({ mode: "light", accent: "green" });
  const { tag } = await homeHtml(request, "plinth-mode=dark; plinth-accent=violet");
  expect(tag).not.toMatch(darkToken);
  expect(tag).toContain('data-accent="green"');

  // The gallery exists only on the dev server; its own root layout reads the cookies.
  const dev = await request.get(`${devOrigin}/dev/components`, {
    headers: { cookie: "plinth-mode=dark; plinth-accent=violet" },
  });
  expect(dev.status()).toBe(200);
  const devTag = (await dev.text()).match(/<html\b[^>]*>/i)?.[0] ?? "";
  expect(devTag).toMatch(darkToken);
  expect(devTag).toContain('data-accent="violet"');
});

test("[SET-011] a hostile theme cookie on a public route is ignored and never reflected", async ({
  request,
}) => {
  await saveTheme({ mode: "light", accent: "green" });
  const { body, tag } = await homeHtml(
    request,
    'plinth-mode=dark" onload="x; plinth-accent=violet" onload="x',
  );
  expect(tag).not.toMatch(darkToken);
  expect(tag).toContain('data-accent="green"');
  expect(body).not.toContain('onload="x');
});

/** Loads `/` with the given OS colour scheme, recording DOM mutations from before the parser starts. */
async function loadWithScheme(browser: Browser, colorScheme: "dark" | "light") {
  const context = await browser.newContext({ colorScheme });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`);
  });
  await page.addInitScript(() => {
    const log: string[] = [];
    (window as unknown as { __themeLog: string[] }).__themeLog = log;
    new MutationObserver((records) => {
      for (const r of records) {
        if (r.type === "attributes" && r.target === document.documentElement)
          log.push(
            `html.class:${(r.target as Element).classList.contains("dark") ? "dark" : "none"}`,
          );
        if (r.type === "childList")
          for (const n of r.addedNodes) if (n.nodeName === "BODY") log.push("body");
      }
    }).observe(document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class"],
    });
  });
  await page.goto(`${prodOrigin}/`);
  await page.waitForLoadState("load");
  const log = await page.evaluate(() => (window as unknown as { __themeLog: string[] }).__themeLog);
  return { context, page, problems, log };
}

test("[SET-009] system mode: no class from the server, the inline script sets it before first paint", async ({
  request,
  browser,
}) => {
  await saveTheme({ mode: "system", accent: "violet" });
  const { body, tag } = await homeHtml(request);
  expect(tag).not.toMatch(darkToken);
  expect(tag).toContain('data-accent="violet"');
  // The script sits in <head>, so it runs before <body> is parsed.
  const head = body.slice(0, body.indexOf("<body"));
  expect(head).toContain('matchMedia("(prefers-color-scheme: dark)")');

  const dark = await loadWithScheme(browser, "dark");
  await expect(dark.page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  await expect(dark.page.locator("html")).toHaveAttribute("data-accent", "violet");
  // The class change is recorded before <body> was inserted: nothing could have painted yet.
  expect(dark.log.indexOf("html.class:dark")).toBeGreaterThanOrEqual(0);
  expect(dark.log.indexOf("html.class:dark")).toBeLessThan(dark.log.indexOf("body"));
  // The script follows later OS changes too.
  await dark.page.emulateMedia({ colorScheme: "light" });
  await expect(dark.page.locator("html")).not.toHaveClass(/(^|\s)dark(\s|$)/);
  expect(dark.problems, "no console errors or hydration warnings").toEqual([]);
  await dark.context.close();

  const light = await loadWithScheme(browser, "light");
  await expect(light.page.locator("html")).not.toHaveClass(/(^|\s)dark(\s|$)/);
  expect(light.log).not.toContain("html.class:dark");
  expect(light.problems, "no console errors or hydration warnings").toEqual([]);
  await light.context.close();
});

test("[SEO-007] system mode under the production CSP: no blocked script, the theme script still applies", async ({
  browser,
}) => {
  await saveTheme({ mode: "system", accent: "green" });
  const context = await browser.newContext({ colorScheme: "dark" });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    // Chrome's GPU driver performance notes ("GL Driver Message … GPU stall due to ReadPixels", from the hero's WebGL
    // cover) are not app errors and depend on the machine's GPU.
    if (/GL Driver Message/.test(m.text())) return;
    if (m.type() === "error" || m.type() === "warning") problems.push(`${m.type()}: ${m.text()}`);
  });
  await page.addInitScript(() => {
    const violations: string[] = [];
    (window as unknown as { __csp: string[] }).__csp = violations;
    document.addEventListener("securitypolicyviolation", (e) =>
      violations.push(`${e.violatedDirective} ${e.blockedURI}`),
    );
  });
  const res = await page.goto(`${prodOrigin}/`);
  expect(res?.headers()["content-security-policy"]).toContain("script-src 'self' 'unsafe-inline'");
  await page.waitForLoadState("load");
  await expect(page.locator("html")).toHaveClass(/(^|\s)dark(\s|$)/);
  // A blocked inline script (the theme script or Next's flight scripts) fires `securitypolicyviolation`: none did.
  expect(await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)).toEqual([]);
  expect(problems, "no CSP or console errors").toEqual([]);
  await context.close();
});

test("[SEO-005] the default OG image follows a saved accent (cached with the site-settings tag)", async ({
  request,
}) => {
  const { PNG } = await import("pngjs");
  // accent-500 of tokens.css (the og-image unit test ties the renderer's colours to the same tokens).
  const accentHex = { orange: "#f97316", blue: "#3b82f6" };
  const ogImageSize = { width: 1200, height: 630 };
  const barPixel = async () => {
    const res = await request.get(await homeOgImageUrl(request));
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toBe("image/png");
    const png = PNG.sync.read(await res.body());
    expect({ width: png.width, height: png.height }).toEqual(ogImageSize);
    const i = (315 * png.width + 12) * 4;
    return `#${[0, 1, 2].map((k) => png.data[i + k]!.toString(16).padStart(2, "0")).join("")}`;
  };
  await saveTheme({ mode: "light", accent: "orange" });
  expect(await barPixel()).toBe(accentHex.orange);
  await saveTheme({ mode: "light", accent: "blue" });
  expect(await barPixel()).toBe(accentHex.blue);
});

test.afterAll(() => dbLock.release());
