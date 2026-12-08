import AxeBuilder from "@axe-core/playwright";
import { sql } from "drizzle-orm";
import { expect, test, type Locator, type Page, type TestInfo } from "@playwright/test";
import { letsTalkStatesFigma } from "../../src/features/messages/components/public/lets-talk-public.figma";
import { FORM_STEPS } from "../../src/features/messages/lib/form";
import { HONEYPOT_FIELD, MESSAGE_ERRORS } from "../../src/features/messages/schemas/messages";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { PUBLIC_CONTACT_EMAIL, VISITOR } from "../fixtures/contact/public";
import {
  answer,
  clearContactBudgets,
  field,
  fillAll,
  form,
  letsTalk,
  messagesFrom,
  nextButton,
  openContact,
  seedPublicContact,
  setContactSettings,
  slot,
} from "../support/contact-public";
import { e2eDbLock } from "../support/db-lock";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { openFixture, setPageTheme, type PublicFixture } from "../support/experience-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * The "Drop a line" form (MSG-072..MSG-075, MSG-090, MSG-092, MSG-095) against the production server on the test
 * branch: the steps, the errors, the URL state, real submissions read back through the admin API, the failure
 * answers, JavaScript off, the payload and the origin check, and axe. Behaviour runs once at 1440; axe at 1440 and 390.
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const once = (info: TestInfo) =>
  test.skip(info.project.name !== "desktop-1440", "behaviour, once at 1440");
const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };

test.beforeAll(async ({ playwright }) => {
  await dbLock.acquire();
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});

test.afterAll(async () => {
  if (fx) await seedPublicContact(fx).catch(() => {});
  await fx?.close();
  await dbLock.release();
});

test.beforeEach(async ({}, info) => {
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  test.skip(
    !["desktop-1920", "desktop-1440", "tablet-768", "mobile-390"].includes(info.project.name),
    "public viewports only",
  );
  await seedPublicContact(fx!);
});

const errorRow = (page: Page) => slot(page, "lets-talk-error");
const question = (page: Page) => form(page).locator("label");

/** The stored message of the visitor, read through the admin API. */
async function readBack(email: string) {
  const rows = await messagesFrom(fx!, email);
  expect(rows, "one stored message").toHaveLength(1);
  const res = await fx!.api.get(`${prodOrigin}/api/admin/messages/${rows[0]!.id}`);
  expect(res.ok(), `GET message: ${res.status()}`).toBe(true);
  return ((await res.json()) as { message: Record<string, unknown> }).message;
}

// ----- Steps -----

test("[MSG-072] each step asks its question, Back keeps the values, each error shows, Enter sends and Shift+Enter adds a line", async ({
  page,
}, info) => {
  once(info);
  await openContact(page, "/");
  await expect(question(page)).toContainText(FORM_STEPS[0].question);
  await expect(field(page)).toHaveAttribute("placeholder", FORM_STEPS[0].placeholder);
  await expect(form(page)).toContainText("01");

  // Empty name: Next stays focusable but aria-disabled; Enter shows the error row, the field invalid and described.
  await expect(nextButton(page)).toHaveAttribute("aria-disabled", "true");
  await field(page).press("Enter");
  await expect(errorRow(page)).toHaveText(MESSAGE_ERRORS.nameRequired);
  await expect(field(page)).toHaveAttribute("aria-invalid", "true");
  await expect(field(page)).toBeFocused();

  await answer(page, "Sample Visitor");
  await expect(question(page)).toContainText(FORM_STEPS[1].question);
  await expect(errorRow(page)).toHaveCount(0);
  await field(page).fill("not-an-email");
  await field(page).press("Enter");
  await expect(errorRow(page)).toHaveText(MESSAGE_ERRORS.email);

  // Back keeps the name; forward again keeps the email typed so far.
  await slot(page, "lets-talk-back").click();
  await expect(field(page)).toHaveValue("Sample Visitor");
  await nextButton(page).click();
  await expect(field(page)).toHaveValue("not-an-email");
  await field(page).fill("visitor@example.com");
  await field(page).press("Enter");
  await expect(question(page)).toContainText(FORM_STEPS[2].question);

  // Step 3: Enter on an empty body shows the error; Shift+Enter adds a line and sends nothing.
  await field(page).press("Enter");
  await expect(errorRow(page)).toHaveText(MESSAGE_ERRORS.bodyRequired);
  await field(page).type("Line one");
  await field(page).press("Shift+Enter");
  await field(page).type("Line two");
  await expect(field(page)).toHaveValue("Line one\nLine two");
  await expect(nextButton(page)).toHaveAttribute("aria-label", FORM_STEPS[2].nextLabel);
});

test("[MSG-074] the step lives in the URL, Back and Forward follow it, a reload cleans it, and nothing is stored", async ({
  page,
  context,
}, info) => {
  once(info);
  await openContact(page, "/");
  const cookiesBefore = await context.cookies();
  await answer(page, "Sample Visitor");
  await expect(page).toHaveURL(/[?&]step=2/);
  await answer(page, "visitor@example.com");
  await expect(page).toHaveURL(/[?&]step=3/);
  await page.goBack();
  await expect(page).toHaveURL(/[?&]step=2/);
  await expect(field(page)).toHaveValue("visitor@example.com");
  await page.goForward();
  await expect(question(page)).toContainText(FORM_STEPS[2].question);
  expect(page.url()).not.toContain("visitor");

  // The in-form Back is a history step too: the browser Back after it goes one more step back, not forward.
  await slot(page, "lets-talk-back").click();
  await expect(page).toHaveURL(/[?&]step=2/);
  await expect(field(page)).toBeFocused();
  await page.goBack();
  await expect(page).not.toHaveURL(/step=/);
  await expect(question(page)).toContainText(FORM_STEPS[0].question);
  await expect(field(page)).toHaveValue("Sample Visitor");

  // A reload loses the answers, so the step falls back to 1 and the URL is cleaned.
  await page.reload();
  await expect(field(page)).toBeEnabled();
  await expect(page).not.toHaveURL(/step=/);
  await expect(question(page)).toContainText(FORM_STEPS[0].question);

  const stored = await page.evaluate(() => ({
    local: Object.keys(localStorage).length,
    session: Object.keys(sessionStorage).length,
  }));
  expect(stored).toEqual({ local: 0, session: 0 });
  // No cookie is written either.
  expect(await context.cookies()).toEqual(cookiesBefore);
});

// ----- Figma states -----

test("[MSG-072] step 2, the error, step 3, sending and success equal the drawn states of 37:231 at 1920 (pixel layer Light)", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "desktop-1920", "the states are drawn once, at 1920");
  const shot = async (name: string, masks: Locator[] = []) => {
    // At rest, as drawn: the field's rule is muted-foreground only while it has no keyboard focus.
    await field(page).blur();
    await expectScreenshotMatchesFigma(form(page), name, { maskElements: masks, iconBudget: 24 });
  };
  await openContact(page, "/");
  await answer(page, "Alex");
  // Next keeps its 40% look while the field is empty (MSG-072); Figma draws the resting button at full opacity.
  await shot("contact-form-step2", [nextButton(page)]);
  await field(page).fill("alex@rivera");
  await field(page).press("Enter");
  await expect(errorRow(page)).toBeVisible();
  // Figma's 1.5px error rule sits on a half pixel (the input is 61.5 high, the state 191.5, `38:237`) where the page's
  // inset rule ends on the 61px box: the input row is masked here and its rule is the strict layer's.
  await shot("contact-form-error", [slot(page, "lets-talk-input")]);
  await field(page).fill("you@email.com");
  await field(page).press("Enter");
  await expect(question(page)).toContainText(FORM_STEPS[2].question);
  await shot("contact-form-step3", [nextButton(page)]);

  await field(page).fill("A frontend role at your team");
  await page.waitForTimeout(3_200);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/contact", async (route) => {
    await held;
    await route.fulfill({ status: 201, contentType: "application/json", body: '{"ok":true}' });
  });
  await nextButton(page).click();
  await expect(form(page)).toHaveAttribute("aria-busy", "true");
  // The spinner is frozen by the screenshot (animations disabled); its glyph is within the icon budget.
  await expectScreenshotMatchesFigma(form(page), "contact-form-sending", { iconBudget: 24 });
  release();
  const success = slot(page, "lets-talk-success");
  await expect(success).toBeVisible();
  await success.getByRole("heading").blur();
  await expectScreenshotMatchesFigma(success, "contact-form-success", {
    iconBudget: 24,
    cornerCap: 28,
  });
});

test("[MSG-072] the states keep the drawn geometry at 1440, 768 and 390 (strict, OD-253)", async ({
  page,
}, info) => {
  const w = ({ "desktop-1440": 1440, "tablet-768": 768, "mobile-390": 390 } as const)[
    info.project.name as "desktop-1440"
  ];
  test.skip(!w, "1440, 768 and 390");
  const f = letsTalkStatesFigma(w);
  const theme: E2eTheme = light;
  await openContact(page, "/");
  await answer(page, "Alex");
  await expectMatchesFigma(form(page), f.stepWithBack, theme);
  await expectMatchesFigma(slot(page, "lets-talk-back"), f.back, theme);
  await field(page).fill("alex@rivera");
  await field(page).press("Enter");
  await expectMatchesFigma(errorRow(page), f.errorRow, theme);
  // The error look: the field's rule turns `destructive` (an inset 1.5px shadow on the 61px box).
  expect(
    await slot(page, "lets-talk-input").evaluate((el) => getComputedStyle(el).boxShadow),
  ).toContain("inset");
  await field(page).fill("you@email.com");
  await field(page).press("Enter");
  await expectMatchesFigma(form(page), f.step3WithBack, theme);
  await field(page).fill("A frontend role at your team");
  await page.waitForTimeout(3_200);
  let release!: () => void;
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/api/contact", async (route) => {
    await held;
    await route.fulfill({ status: 201, contentType: "application/json", body: '{"ok":true}' });
  });
  await nextButton(page).click();
  await expect(form(page)).toHaveAttribute("aria-busy", "true");
  await expectMatchesFigma(nextButton(page), f.sendingNext, theme);
  release();
  const success = slot(page, "lets-talk-success");
  await expect(success).toBeVisible();
  await expectMatchesFigma(success, f.success, theme);
  await expectMatchesFigma(slot(page, "lets-talk-success-check"), f.successCheck, theme);
});

// ----- Submissions -----

test("[MSG-073] a real submission from / reaches the inbox as source section with normalised values; one from /contact as source page", async ({
  page,
}, info) => {
  once(info);
  await openContact(page, "/");
  await fillAll(page, VISITOR);
  await nextButton(page).click();
  const success = slot(page, "lets-talk-success");
  await expect(success).toBeVisible();
  await expect(success.getByRole("heading")).toHaveText("Thanks, Sample — message sent.");
  await expect(success.getByRole("heading")).toBeFocused();
  // The card repeats the address as typed (trimmed); the stored one has its domain lower-cased.
  await expect(success).toContainText("Visitor@Example.com");

  const fromHome = await readBack("Visitor@example.com");
  expect(fromHome).toMatchObject({
    name: "Sample Visitor",
    email: "Visitor@example.com",
    body: "Hello!\nA freelance project for a booking site.",
    source: "section",
  });

  // Send another resets to step 1, empty.
  await slot(page, "lets-talk-again").click();
  await expect(field(page)).toHaveValue("");
  await expect(question(page)).toContainText(FORM_STEPS[0].question);

  await openContact(page, "/contact");
  await fillAll(page, { name: "Page Visitor", email: "page@example.com", body: "From the page." });
  await nextButton(page).click();
  await expect(slot(page, "lets-talk-success")).toBeVisible();
  expect(await readBack("page@example.com")).toMatchObject({ source: "page" });
});

test("[MSG-073] a double click sends once", async ({ page }, info) => {
  once(info);
  let posts = 0;
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/contact")) posts += 1;
  });
  await openContact(page, "/");
  await fillAll(page, { name: "Double", email: "double@example.com", body: "Twice?" });
  await nextButton(page).dblclick();
  await expect(slot(page, "lets-talk-success")).toBeVisible();
  expect(posts).toBe(1);
  expect(await messagesFrom(fx!, "double@example.com")).toHaveLength(1);
});

test("[MSG-073] the 429 answers show their own copy and keep the values; each try spends one fresh token, fetched once after the failure", async ({
  page,
}, info) => {
  once(info);
  // Every token round trip and every POST's token, from the first focus on.
  let tokenFetches = 0;
  const posted: string[] = [];
  page.on("request", (r) => {
    if (r.url().endsWith("/api/contact/token")) tokenFetches += 1;
    if (r.method() === "POST" && r.url().endsWith("/api/contact"))
      posted.push((JSON.parse(r.postData() ?? "{}") as { token: string }).token);
  });
  await openContact(page, "/");
  await fillAll(page, { name: "Busy", email: "busy@example.com", body: "Busy?" });
  expect(tokenFetches).toBe(1);

  // Per client (answered by the server after five attempts from one address).
  await page.route("**/api/contact", (route) =>
    route.fulfill({
      status: 429,
      headers: { "retry-after": "1200", "content-type": "application/json" },
      body: JSON.stringify({ error: { code: "rate_limited", message: "x" } }),
    }),
  );
  await nextButton(page).click();
  await expect(errorRow(page)).toHaveText(
    "Too many messages from this connection. Please try again in 20 minutes.",
  );
  await page.unroute("**/api/contact");
  // The spent token is dropped and one fresh token is fetched right away, so it has aged by the next try.
  await expect.poll(() => tokenFetches).toBe(2);

  // Site-wide: the real budget filled to its limit (spent only after the honeypot and token checks).
  await fx!.db.execute(
    sql`insert into rate_limit (name, key, window_start, count, expires_at)
        values ('contactGlobal', 'site', now(), 50, now() + interval '1 hour')
        on conflict (name, key) do update
        set count = 50, window_start = now(), expires_at = now() + interval '1 hour'`,
  );
  await nextButton(page).click();
  await expect(errorRow(page)).toHaveText(
    /^Lots of messages are arriving right now\. Please try again in \d+ minutes?\.$/,
  );
  await expect(field(page)).toHaveValue("Busy?");
  // One silent refetch round trip after site_busy, no retry of the POST.
  await expect.poll(() => tokenFetches).toBe(3);
  expect(posted).toHaveLength(2);

  // The budget frees up: the next try uses the token fetched after site_busy and goes through.
  await clearContactBudgets(fx!);
  await nextButton(page).click();
  await expect(slot(page, "lets-talk-success")).toBeVisible();
  expect(tokenFetches).toBe(3);
  expect(posted).toHaveLength(3);
  expect(new Set(posted).size).toBe(3);
  expect(await messagesFrom(fx!, "busy@example.com")).toHaveLength(1);
});

test("[MSG-073] a failed verification is retried once with a fresh token; a network failure keeps the values", async ({
  page,
}, info) => {
  once(info);
  await openContact(page, "/");
  await fillAll(page, { name: "Retry", email: "retry@example.com", body: "Again?" });
  const bodies: string[] = [];
  let first = true;
  await page.route("**/api/contact", async (route) => {
    bodies.push(route.request().postData() ?? "");
    if (first) {
      first = false;
      return route.fulfill({
        status: 400,
        contentType: "application/json",
        body: JSON.stringify({ error: { code: "verification_failed", message: "x" } }),
      });
    }
    // The retry waits until its fresh token is old enough, then reaches the real server.
    return route.continue();
  });
  await nextButton(page).click();
  await expect(slot(page, "lets-talk-success")).toBeVisible();
  expect(bodies).toHaveLength(2);
  const [a, b] = bodies.map((x) => JSON.parse(x) as { token: string });
  expect(a!.token).not.toBe(b!.token);
  expect(await messagesFrom(fx!, "retry@example.com")).toHaveLength(1);
  await page.unroute("**/api/contact");

  await slot(page, "lets-talk-again").click();
  await fillAll(page, { name: "Offline", email: "offline@example.com", body: "Lost?" });
  await page.route("**/api/contact", (route) => route.abort("internetdisconnected"));
  await nextButton(page).click();
  await expect(errorRow(page)).toHaveText(
    `Couldn't send your message. Please try again, or email ${PUBLIC_CONTACT_EMAIL}.`,
  );
  await expect(errorRow(page).getByRole("link", { name: PUBLIC_CONTACT_EMAIL })).toHaveAttribute(
    "href",
    `mailto:${PUBLIC_CONTACT_EMAIL}`,
  );
  await expect(field(page)).toHaveValue("Lost?");
});

test("[MSG-090] the request carries only the fields, the source, the token and the empty honeypot", async ({
  page,
}, info) => {
  once(info);
  await openContact(page, "/");
  await fillAll(page, { name: "Payload", email: "payload@example.com", body: "Check." });
  const request = page.waitForRequest(
    (r) => r.method() === "POST" && r.url().endsWith("/api/contact"),
  );
  await nextButton(page).click();
  const sent = await request;
  expect(sent.headers()["content-type"]).toContain("application/json");
  const body = JSON.parse(sent.postData() ?? "{}") as Record<string, unknown>;
  expect(Object.keys(body).sort()).toEqual(
    ["body", "email", "name", "source", "token", HONEYPOT_FIELD].sort(),
  );
  expect(body).toMatchObject({
    name: "Payload",
    email: "payload@example.com",
    body: "Check.",
    source: "section",
    [HONEYPOT_FIELD]: "",
  });
  await expect(slot(page, "lets-talk-success")).toBeVisible();
  const [row] = await messagesFrom(fx!, "payload@example.com");
  expect(Object.keys(row!)).not.toEqual(expect.arrayContaining(["ip", "userAgent", "referrer"]));
});

test("[MSG-090] markup and a javascript: string sent through the public form stay text in the admin", async ({
  page,
  browser,
}, info) => {
  once(info);
  const body = `<img src=x onerror="window.__xss=1"> javascript:window.__xss=2`;
  await openContact(page, "/");
  await fillAll(page, { name: "Markup Visitor", email: "markup@example.com", body });
  await nextButton(page).click();
  await expect(slot(page, "lets-talk-success")).toBeVisible();
  const [row] = await messagesFrom(fx!, "markup@example.com");
  expect(row!.body).toBe(body);

  const context = await browser.newContext({
    storageState: await (
      fx!.api as unknown as { storageState: () => Promise<never> }
    ).storageState(),
  });
  const admin = await context.newPage();
  await admin.goto(`${prodOrigin}/admin/messages?id=${row!.id}`);
  const detail = admin.locator('[data-slot="message-detail"]');
  await expect(detail).toContainText(body);
  await expect(detail.locator("img[src=x]")).toHaveCount(0);
  await expect(admin.locator('a[href^="javascript:"]')).toHaveCount(0);
  expect(await admin.evaluate(() => (window as { __xss?: number }).__xss)).toBeUndefined();
  await context.close();
});

test("[MSG-092] another origin cannot submit", async ({ playwright }, info) => {
  once(info);
  const api = await playwright.request.newContext();
  const token = (
    (await (await api.get(`${prodOrigin}/api/contact/token`)).json()) as {
      token: string;
    }
  ).token;
  await new Promise((r) => setTimeout(r, 3_200));
  const data = {
    name: "Cross",
    email: "cross@example.com",
    body: "From elsewhere.",
    source: "section",
    token,
    [HONEYPOT_FIELD]: "",
  };
  const res = await api.post(`${prodOrigin}/api/contact`, {
    headers: { origin: "https://evil.example.test", "x-forwarded-for": "10.96.1.1" },
    data,
  });
  expect(res.status()).toBe(403);
  const none = await api.post(`${prodOrigin}/api/contact`, {
    headers: { "x-forwarded-for": "10.96.1.2" },
    data,
  });
  expect(none.status()).toBe(403);
  // A "simple" text/plain request (no preflight) from the site's own origin is refused too.
  const plain = await api.post(`${prodOrigin}/api/contact`, {
    headers: {
      origin: prodOrigin,
      "content-type": "text/plain",
      "x-forwarded-for": "10.96.1.3",
    },
    data: JSON.stringify(data),
  });
  expect(plain.status()).toBe(415);
  expect(await messagesFrom(fx!, "cross@example.com")).toHaveLength(0);
  await api.dispose();
});

test("[MSG-073] a closed form answers its copy (409 form_closed)", async ({ page }, info) => {
  once(info);
  await openContact(page, "/");
  await fillAll(page, { name: "Closed", email: "closed@example.com", body: "Closed?" });
  await setContactSettings(fx!.api, { formEnabled: false });
  await nextButton(page).click();
  await expect(errorRow(page)).toContainText("The form is closed right now.");
});

// ----- No JavaScript -----

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });
  test("[MSG-075] the step 1 field is disabled and the notice offers the email", async ({
    page,
    request,
  }, info) => {
    once(info);
    await page.goto(`${prodOrigin}/`);
    await expect(letsTalk(page)).toBeVisible();
    await expect(field(page)).toBeDisabled();
    // Chromium under automation keeps parsing <noscript> as with scripting on, so its notice is read from the HTML.
    const html = await (await request.get(`${prodOrigin}/`)).text();
    const notice =
      [...html.matchAll(/<noscript>(.*?)<\/noscript>/gs)]
        .map((m) => m[1]!)
        .find((text) => text.includes("Turn on JavaScript to use the form")) ?? "";
    expect(notice).toContain("Turn on JavaScript to use the form");
    expect(notice).toContain(`href="mailto:${PUBLIC_CONTACT_EMAIL}"`);
  });
});

// ----- Accessibility -----

test("[MSG-095] the form's names, live region, errors, focus, honeypot and reduced motion, and axe on / and /contact on each step, in error and in success (Light/Dark)", async ({
  page,
}, info) => {
  const name = info.project.name;
  test.skip(name !== "desktop-1440" && name !== "mobile-390", "1440 and 390");
  test.setTimeout(240_000);
  const axe = async (state: string) => {
    for (const theme of [light, dark]) {
      await setPageTheme(page, theme.mode, theme.accent);
      const { violations } = await new AxeBuilder({ page })
        .include("#contact")
        .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
        .analyze();
      expect(violations, `axe ${page.url()} ${state} ${theme.mode}`).toEqual([]);
    }
    await setPageTheme(page, "light", "green");
  };
  // Reduced motion: no step transition and a static spinner.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const running = () => form(page).evaluate((el) => el.getAnimations({ subtree: true }).length);

  for (const path of ["/", "/contact"] as const) {
    await clearContactBudgets(fx!);
    await openContact(page, path);
    await expect(page.getByRole("form", { name: /drop a line/i })).toBeVisible();
    // The honeypot is outside the accessibility tree and the tab order.
    const honeypot = form(page).locator(`input[name="${HONEYPOT_FIELD}"]`);
    await expect(honeypot).toHaveAttribute("aria-hidden", "true");
    await expect(honeypot).toHaveAttribute("tabindex", "-1");
    // Role queries skip what is outside the accessibility tree: only the step's own field is a textbox.
    await expect(form(page).getByRole("textbox")).toHaveCount(1);
    await axe("step 1");

    // Error: described by the announced error text.
    await field(page).press("Enter");
    const describedBy = await field(page).getAttribute("aria-describedby");
    expect(describedBy).toBeTruthy();
    await expect(page.locator(`[id="${describedBy}"]`)).toHaveText(MESSAGE_ERRORS.nameRequired);
    await expect(errorRow(page)).toHaveAttribute("role", "alert");
    await axe("error");

    await answer(page, "Sample Visitor");
    await expect(form(page).getByRole("status")).toHaveText("Step 2 of 3");
    await expect(field(page)).toBeFocused();
    expect(await running()).toBe(0);
    await axe("step 2");
    // Back moves focus to the previous step's input, never to the body.
    await slot(page, "lets-talk-back").click();
    await expect(field(page)).toHaveValue("Sample Visitor");
    await expect(field(page)).toBeFocused();
    await nextButton(page).click();
    await answer(page, "visitor@example.com");
    await expect(field(page)).toBeFocused();
    await axe("step 3");

    await field(page).fill("Hello.");
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/api/contact", async (route) => {
      await held;
      await route.fulfill({ status: 201, contentType: "application/json", body: '{"ok":true}' });
    });
    await nextButton(page).click();
    await expect(form(page)).toHaveAttribute("aria-busy", "true");
    const spinner = nextButton(page).locator("svg").first();
    expect(await spinner.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
    expect(await running()).toBe(0);
    release();
    await expect(slot(page, "lets-talk-success").getByRole("heading")).toBeFocused();
    await page.unroute("**/api/contact");
    await axe("success");
  }
});
