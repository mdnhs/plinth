import { eq, inArray } from "drizzle-orm";
import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { contactSettings, messages, rateLimit, siteSettings } from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import {
  PUBLIC_CONTACT_EMAIL,
  PUBLIC_CONTACT_SECTION,
  PUBLIC_SOCIALS,
} from "../fixtures/contact/public";
import type { PublicFixture } from "./experience-public";
import { prodOrigin } from "./servers";

/*
 * Fixtures of the public Let's Talk / Contact e2e specs (MSG-042, MSG-043, MSG-070..MSG-097): the drawn contact
 * content (sample seed plus the drawn Connect links) written straight into the test branch and revalidated through the
 * admin API (contact settings, site settings, profile publish and the homepage layout each revalidate their tag).
 */

type SettingsPatch = Record<string, unknown>;

/** Writes a contact settings patch through the API (revalidates `contact`). */
export async function setContactSettings(api: APIRequestContext, patch: SettingsPatch) {
  const got = await api.get(`${prodOrigin}/api/admin/contact-settings`);
  expect(got.ok(), `GET contact-settings: ${got.status()}`).toBe(true);
  const { settings } = (await got.json()) as { settings: { version: number } };
  const res = await api.put(`${prodOrigin}/api/admin/contact-settings`, {
    data: { settings: patch, version: settings.version },
  });
  expect(res.ok(), `PUT contact-settings: ${res.status()} ${await res.text()}`).toBe(true);
}

/** Writes the contact email through the site settings API (revalidates `site-settings`). */
export async function setContactEmail(api: APIRequestContext, email: string | null) {
  const got = await api.get(`${prodOrigin}/api/admin/settings`);
  expect(got.ok(), `GET settings: ${got.status()}`).toBe(true);
  const { version } = (await got.json()) as { version: number };
  const res = await api.patch(`${prodOrigin}/api/admin/settings`, {
    data: { version, contactEmail: email },
  });
  expect(res.ok(), `PATCH settings: ${res.status()} ${await res.text()}`).toBe(true);
}

/** Publishes the profile with these social links (revalidates `profile`). */
export async function setSocials(api: APIRequestContext, socials: readonly object[]) {
  const state = await (await api.get(`${prodOrigin}/api/admin/profile`)).json();
  const res = await api.post(`${prodOrigin}/api/admin/profile/publish`, {
    data: { version: state.version, profile: { ...state.editing, socialLinks: socials } },
  });
  expect(res.status(), `publish profile: ${await res.text()}`).toBe(200);
}

/** Sets the layout's `contact` entry (revalidates `homepage-layout`). */
export async function setContactLayout(
  api: APIRequestContext,
  options: { visible?: boolean; title?: string; intro?: string } = {},
) {
  const got = await api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET sections: ${got.status()}`).toBe(true);
  const layout = await got.json();
  type Entry = { type: string; visible: boolean; title?: string; intro?: string };
  const next = (layout.sections as Entry[]).map((s) => {
    if (s.type !== "contact") return s;
    const rest = { ...s };
    delete rest.title;
    delete rest.intro;
    return {
      ...rest,
      visible: options.visible ?? true,
      title: options.title ?? PUBLIC_CONTACT_SECTION.title,
      intro: options.intro ?? PUBLIC_CONTACT_SECTION.intro,
    };
  });
  const res = await api.put(`${prodOrigin}/api/admin/sections`, {
    data: { sections: next, version: layout.version },
  });
  expect(res.ok(), `PUT sections: ${res.status()} ${await res.text()}`).toBe(true);
}

/** Clears the contact budgets (per client, site-wide and spent nonces) so every test starts with a fresh hour. */
export async function clearContactBudgets(fx: PublicFixture) {
  await fx.db
    .delete(rateLimit)
    .where(inArray(rateLimit.name, ["contact", "contactGlobal", "contactNonce"]));
}

/**
 * The drawn public contact content: the sample contact settings row, the drawn email, the drawn Connect links, the
 * `contact` layout entry visible with the drawn title and intro, no messages and fresh budgets. Every tag is
 * revalidated through the API.
 */
export async function seedPublicContact(fx: PublicFixture) {
  await seed(fx.db);
  await fx.db.delete(contactSettings);
  await seedSample(fx.db);
  await fx.db.delete(messages);
  await clearContactBudgets(fx);
  await fx.db.update(siteSettings).set({ contactEmail: null }).where(eq(siteSettings.id, 1));
  // Writing every value through the API revalidates each tag the public reads use.
  await setContactSettings(fx.api, { formEnabled: true, spamProtection: true, pageVisible: true });
  await setContactEmail(fx.api, PUBLIC_CONTACT_EMAIL);
  await setSocials(fx.api, PUBLIC_SOCIALS);
  await setContactLayout(fx.api);
}

/** The stored messages of one sender, newest first. */
export async function messagesFrom(fx: PublicFixture, email: string) {
  return fx.db.select().from(messages).where(eq(messages.email, email));
}

export const slot = (page: Page, name: string) => page.locator(`[data-slot="${name}"]`);

/** The section (home) or the content row (Contact page) holding the form. */
export const letsTalk = (page: Page) => page.locator("#contact");
export const form = (page: Page) => letsTalk(page).locator('[data-slot="lets-talk-form"]');
export const field = (page: Page) =>
  form(page)
    .locator('[data-slot="lets-talk-input"]')
    .locator("input:not([name=contact_ref]), textarea");
export const nextButton = (page: Page) => form(page).locator('[data-slot="lets-talk-next"]');

/** Opens a page and waits until the form island has hydrated (its field is enabled). */
export async function openContact(page: Page, path: "/" | "/contact") {
  await page.goto(`${prodOrigin}${path}`);
  await page.evaluate(() => document.fonts.ready);
  await letsTalk(page).scrollIntoViewIfNeeded();
  await expect(field(page)).toBeEnabled();
}

/** Types one answer and goes on with Enter (steps 1 and 2) or the Next button. */
export async function answer(page: Page, value: string) {
  await field(page).fill(value);
  await nextButton(page).click();
}

/** Fills the three steps; the third is left for the caller to send. Waits out the token's 3 s minimum age. */
export async function fillAll(page: Page, values: { name: string; email: string; body: string }) {
  await field(page).focus();
  const tokenAt = Date.now();
  await answer(page, values.name);
  await expect(page).toHaveURL(/step=2/);
  await answer(page, values.email);
  await expect(page).toHaveURL(/step=3/);
  await field(page).fill(values.body);
  const wait = 3_200 - (Date.now() - tokenAt);
  if (wait > 0) await page.waitForTimeout(wait);
}
