import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  githubHeroStatsFigma,
  type HeroStatsWidth,
} from "../../src/features/github/components/public/github-public.figma";
import {
  experience,
  experienceOrder,
  experienceSlugRedirect,
  profile,
  project,
  projectOrder,
  projectSlugRedirect,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { e2eDbLock } from "../support/db-lock";
import {
  openFixture,
  revalidateExperience,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { clearGithubState, E2E_GITHUB_LOGIN, setGithubState } from "../support/github-fixture";
import { GITHUB_SECTION, revalidateGithub } from "../support/github-public";
import { revalidateProjects } from "../support/projects-public";
import { prodOrigin } from "../support/servers";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";

/*
 * The hero's proof stats with all four sources present (GHB-082): the sample roles (Experience, orders 1 and 2), the
 * drawn GitHub calendar (3, total 1045) and the sample featured project (Projects, 4). The row is compared with
 * `123:7330` (1920), `123:7344` (768) and `123:7358` (390) in both layers; the values are masked by the pixel layer
 * (the years stat follows the clock), the label texts and the geometry are asserted. No token is stored, so nothing
 * can reach GitHub.
 */

test.describe.configure({ mode: "serial", timeout: 120_000 });

const testUrl = e2eTestDatabaseUrl();
const dbLock = e2eDbLock(testUrl);
let fx: PublicFixture | undefined;
let notReady: string | undefined;

const WIDTHS: Record<string, HeroStatsWidth> = {
  "desktop-1920": 1920,
  "tablet-768": 768,
  "mobile-390": 390,
};
const widthOf = (info: TestInfo) => WIDTHS[info.project.name];
const light: E2eTheme = { mode: "light", accent: "green" };
const LABELS = [
  "building for the web",
  "product companies",
  "GitHub contributions this year",
  "featured case studies",
];

/** Shows the Experience, GitHub and Projects layout entries (the GitHub stat needs its section shown, OD-273). */
async function showStatSections(fx: PublicFixture) {
  const got = await fx.api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET /api/admin/sections: ${got.status()}`).toBe(true);
  const layout = await got.json();
  type Entry = { type: string; visible: boolean; title?: string; intro?: string };
  const sections = (layout.sections as Entry[]).map((s) =>
    s.type === "github"
      ? { ...s, visible: true, ...GITHUB_SECTION }
      : s.type === "experience" || s.type === "projects"
        ? { ...s, visible: true }
        : s,
  );
  const res = await fx.api.put(`${prodOrigin}/api/admin/sections`, {
    data: { sections, version: layout.version },
  });
  expect(res.ok(), `PUT /api/admin/sections: ${res.status()} ${await res.text()}`).toBe(true);
}

test.beforeAll(() => dbLock.acquire());
test.beforeAll(async ({ playwright }) => {
  notReady = await testDbNotReadyReason(testUrl);
  if (notReady) return;
  fx = await openFixture(playwright, testUrl!);
  const { db, api } = fx;
  await seed(db);
  // The sample roles, projects and profile, re-inserted into empty tables (another spec may have changed them).
  await db.delete(experienceSlugRedirect);
  await db.delete(experience);
  await db.delete(experienceOrder);
  await db.delete(projectSlugRedirect);
  await db.delete(project);
  await db.delete(projectOrder);
  await db.delete(profile);
  await seedSample(db);
  // The drawn calendar under the sample handle, written by the fixture (no token, so nothing refreshes).
  await setGithubState(db, { username: E2E_GITHUB_LOGIN, token: null, snapshot: "ready" });
  await showStatSections(fx);
  await revalidateGithub(api);
  await revalidateProjects(api);
  await revalidateExperience(api);
});
test.afterAll(async () => {
  if (fx) {
    await clearGithubState(fx.db).catch(() => {});
    await revalidateGithub(fx.api).catch(() => {});
    await fx.close();
  }
  await dbLock.release();
});
test.beforeEach(async ({}, info) => {
  test.skip(!widthOf(info), "the three drawn widths");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
});

const row = (page: Page) => page.locator('[data-slot="hero-proof-stats"]');
const stats = (page: Page) => row(page).locator('[data-slot="hero-proof-stat"]');

/** Opens `/` until the four stats show (a revalidated `/` may serve the stale copy once while it regenerates). */
async function openHero(page: Page) {
  await expect(async () => {
    await page.goto(`${prodOrigin}/`);
    await expect(stats(page)).toHaveCount(4, { timeout: 1_000 });
  }).toPass({ timeout: 30_000 });
  await page.evaluate(() => document.fonts.ready);
  await row(page).scrollIntoViewIfNeeded();
}

test("[GHB-082] the hero shows the four stats in the drawn order, GitHub third with the grouped total", async ({
  page,
}) => {
  await openHero(page);
  await expect(stats(page).locator("dt")).toHaveText(LABELS);
  await expect(stats(page).nth(2).locator("dd")).toHaveText("1,045");
  // The value reads before its label (`order`), as drawn, while the markup keeps term then description.
  for (const i of [0, 1, 2, 3]) {
    const [dd, dt] = [
      (await stats(page).nth(i).locator("dd").boundingBox())!,
      (await stats(page).nth(i).locator("dt").boundingBox())!,
    ];
    expect(dd.y).toBeLessThan(dt.y);
  }
});

test("[GHB-082] the proof stats row matches the Figma row at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info)!;
  const f = githubHeroStatsFigma(w);
  await openHero(page);
  await expectMatchesFigma(row(page), f.row, light);
  const base = (await row(page).boundingBox())!;
  for (const [i, stat] of f.stats.entries()) {
    const el = stats(page).nth(i);
    await expectMatchesFigma(el, stat.figma, light);
    const box = (await el.boundingBox())!;
    expect(Math.abs(box.x - base.x - stat.at.x), `stat ${i} x`).toBeLessThanOrEqual(0.5);
    expect(Math.abs(box.y - base.y - stat.at.y), `stat ${i} y`).toBeLessThanOrEqual(0.5);
    await expectMatchesFigma(el.locator("dd"), f.value, light);
    await expectMatchesFigma(el.locator("dt"), f.label, light);
  }
  const githubLabel = (await stats(page).nth(2).locator("dt").boundingBox())!;
  expect(Math.abs(githubLabel.height - f.githubLabelHeight)).toBeLessThanOrEqual(0.5);
});

test("[GHB-082] the proof stats row matches the Figma frame pixels", async ({ page }, info) => {
  const w = widthOf(info)!;
  await openHero(page);
  // From 768 the three 1px dividers sit on fractional x (1920: 196.75, 414.5, 632.25; 768: 165.25, 351.5, 537.75):
  // Figma anti-aliases each over two columns, Chrome snaps it to one. Measured exactly one pixel per divider row
  // (1920: 3 x 42 = 126; 768: 42 + 58 + 42 = 142); their x, width and colour are pinned by the strict layer above.
  const dividers = githubHeroStatsFigma(w)
    .stats.slice(1)
    .reduce((sum, stat) => sum + (w === 390 ? 0 : stat.figma.height!), 0);
  await expectScreenshotMatchesFigma(row(page), "github-hero-stats", { extraBudget: dividers });
});
