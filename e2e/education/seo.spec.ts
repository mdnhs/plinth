import { expect, test, type Page, type TestInfo } from "@playwright/test";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import {
  clearPublicEducation,
  figmaEducation,
  seedPublicEducation,
  setStructuredData,
  type EducationRow,
} from "../support/education-public";
import { openFixture, serveE2eMedia, type PublicFixture } from "../support/experience-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";

/*
 * Education JSON-LD on `/` (EDU-075, OD-168) and its visibility (EDU-008) against the production server on the test
 * branch. Data rules: once, at 1440.
 */

test.describe.configure({ mode: "serial" });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const once = (info: TestInfo) => test.skip(info.project.name !== "desktop-1440", "once, at 1440");

const hidden: EducationRow = {
  ...figmaEducation(),
  degree: "MSc in Hidden Studies",
  institution: "Hidden University",
  logoKey: null,
  logoVariants: [],
  visible: false,
};

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
});
test.afterAll(async () => {
  if (fx) {
    await clearPublicEducation(fx).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({ page }, info) => {
  once(info);
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  await seedPublicEducation(fx!, [figmaEducation()]);
  await serveE2eMedia(page);
});

/** The `ItemList` blocks of `/` (raw script text and parsed). */
async function credentialLists(page: Page) {
  const res = await page.goto(`${prodOrigin}/`);
  expect(res?.status()).toBe(200);
  const blocks = await page
    .locator('script[type="application/ld+json"]')
    .evaluateAll((nodes) => nodes.map((n) => n.textContent ?? ""));
  return blocks
    .map((raw) => ({ raw, data: JSON.parse(raw) as Record<string, unknown> }))
    .filter((b) => b.data["@type"] === "ItemList");
}

test("[EDU-075] / renders one ItemList of EducationalOccupationalCredential items with the switch on", async ({
  page,
}) => {
  const lists = await credentialLists(page);
  expect(lists).toHaveLength(1);
  expect(lists[0]!.data).toEqual({
    "@context": "https://schema.org",
    "@type": "ItemList",
    itemListElement: [
      {
        "@type": "ListItem",
        position: 1,
        item: {
          "@type": "EducationalOccupationalCredential",
          name: "BSc in Computer Science and Engineering",
          credentialCategory: "degree",
          recognizedBy: {
            "@type": "EducationalOrganization",
            name: "Westbrook Institute of Technology",
            address: "Lisbon, Portugal",
          },
          dateCreated: "2023",
        },
      },
    ],
  });
});

test("[EDU-075] no Education JSON-LD while the Structured data switch is off", async ({ page }) => {
  await setStructuredData(fx!.api, false);
  // A revalidated `/` may serve the stale copy once while it regenerates (integration: heavier page): poll.
  try {
    await expect
      .poll(async () => (await credentialLists(page)).length, { timeout: 30_000 })
      .toBe(0);
  } finally {
    await setStructuredData(fx!.api, true);
  }
  await expect.poll(async () => (await credentialLists(page)).length, { timeout: 30_000 }).toBe(1);
});

test("[EDU-075] no Education JSON-LD when no entry is visible", async ({ page }) => {
  await seedPublicEducation(fx!, [hidden]);
  expect(await credentialLists(page)).toHaveLength(0);
});

test("[EDU-008] a hidden entry never reaches the JSON-LD", async ({ page }) => {
  await seedPublicEducation(fx!, [figmaEducation(), hidden]);
  const [list] = await credentialLists(page);
  expect(list!.raw).not.toContain("Hidden University");
  expect((list!.data.itemListElement as unknown[]).length).toBe(1);
});

test("[EDU-075] a </script> institution name is escaped and a Bengali name stays intact", async ({
  page,
}) => {
  const attack = "Evil </script><script>window.__pwned = 1</script> College";
  const bengali = "ঢাকা বিশ্ববিদ্যালয়";
  await seedPublicEducation(fx!, [
    { ...figmaEducation(), institution: attack },
    { ...figmaEducation(), degree: "স্নাতকোত্তর", institution: bengali },
  ]);
  const lists = await credentialLists(page);
  expect(lists).toHaveLength(1);
  const { raw, data } = lists[0]!;
  expect(raw).not.toContain("</script");
  expect(raw).toContain("\\u003c/script\\u003e");
  expect(
    await page.evaluate(() => (window as unknown as { __pwned?: number }).__pwned),
  ).toBeUndefined();
  const items = (
    data.itemListElement as { item: { name: string; recognizedBy: { name: string } } }[]
  ).map((e) => e.item);
  expect(items[0]!.recognizedBy.name).toBe(attack);
  expect(items[1]!.recognizedBy.name).toBe(bengali);
  expect(items[1]!.name).toBe("স্নাতকোত্তর");
});

test("[EDU-075] Education adds no sitemap URL", async ({ request }) => {
  const sitemap = await (await request.get(`${prodOrigin}/sitemap.xml`)).text();
  expect(sitemap).not.toContain("/education");
});
