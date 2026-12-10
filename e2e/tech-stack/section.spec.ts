import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page, type TestInfo } from "@playwright/test";
import {
  techPillFigma,
  techUndrawnFigma,
  type Width,
} from "../../src/features/tech-stack/components/public/tech-stack-public.figma";
import { education, testimonials } from "../../src/server/db/schema";
import { seedSample } from "../../src/server/db/seed-sample";
import { figmaEducation } from "../support/education-public";
import { testDbNotReadyReason } from "../../src/server/db/test-ready";
import { revalidateProjects } from "../support/projects-public";
import type { FixtureGroup } from "../fixtures/tech-stack/admin";
import { PUBLIC_DISPLAY, PUBLIC_STACK } from "../fixtures/tech-stack/public";
import { e2eDbLock } from "../support/db-lock";
import {
  expectPageStripes,
  openFixture,
  revalidateEducationOrder,
  revalidateExperience,
  deleteBlogPosts,
  revalidateTestimonials,
  setPageTheme,
  stripeMasks,
  type PublicFixture,
} from "../support/experience-public";
import { expectMatchesFigma } from "../support/figma-expect";
import { expectScreenshotMatchesFigma } from "../support/figma-screenshot";
import { prodOrigin } from "../support/servers";
import {
  adminStack,
  clearPublicStack,
  expectGroupFocusOutline,
  openHome,
  pill,
  seedPublicStack,
  serveStackLogos,
  setStackLayout,
  slot,
  strictSection,
} from "../support/tech-stack-public";
import { e2eTestDatabaseUrl } from "../support/test-db";
import type { E2eTheme } from "../support/theme";
import { clearGithubState } from "../support/github-fixture";

/*
 * The home Tech Stack section (TEC-008, TEC-022, TEC-060..TEC-063, TEC-065, TEC-066, TEC-075, TEC-086, TEC-087)
 * against the production server on the test branch: the Figma rows at the four widths (strict and pixel layers) with
 * the home-drawn fixture, the content and display rules, the page-vs-API comparison, publish-then-fetch and
 * visibility. Data rules run once, at 1440. The auto-scroll is in motion.spec.ts.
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
const once = (info: TestInfo) => test.skip(widthOf(info) !== 1440, "data rule, once at 1440");
const light: E2eTheme = { mode: "light", accent: "green" };
const dark: E2eTheme = { mode: "dark", accent: "green" };
const violet: E2eTheme = { mode: "light", accent: "violet" };

/** The drawn stack plus a hidden technology and a group whose only technology is hidden (TEC-022, TEC-066). */
const WITH_HIDDEN: FixtureGroup[] = [
  {
    ...PUBLIC_STACK[0]!,
    technologies: [
      ...PUBLIC_STACK[0]!.technologies.slice(0, 2),
      { name: "Hidden Framework", logo: null, visible: false },
      ...PUBLIC_STACK[0]!.technologies.slice(2),
    ],
  },
  { name: "Hidden Group", technologies: [{ name: "Secret Tool", logo: null, visible: false }] },
  ...PUBLIC_STACK.slice(1),
];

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
  test.skip(!widthOf(info), "page viewports");
  test.skip(Boolean(notReady), `needs a prepared test branch: ${notReady}`);
  // Each test seeds after its own width check (the API's per-client budget, as the Education spec).
  await serveStackLogos(page);
});

test("[TEC-061] the home Tech Stack section matches the Figma rows at this width (strict layer)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await seedPublicStack(fx!);
  await openHome(page);
  await strictSection(page, w, light);
  const inner = (await slot(page, "stack-content-inner").boundingBox())!;
  expect(Math.round(inner.x)).toBe(w >= 1440 ? (w - 896) / 2 : 0);
  const tall = await page.evaluate(() => document.body.scrollHeight >= window.innerHeight);
  if (tall) await expectPageStripes(page, w);
});

/** Extra pixels of the section baseline per width: measured 109 / 109 / 258 / 278 (2026-12-08). */
const PIXEL_EXTRA: Record<Width, number> = { 1920: 125, 1440: 125, 768: 295, 390: 320 };

/** The pills that are not the first of their row (their left edge is not the list's). */
async function laterPills(page: Page) {
  const all = await page.locator('#stack [data-slot="tech-pill"]').all();
  const later = [];
  for (const el of all) {
    const offset = await el.evaluate(
      (li) => li.getBoundingClientRect().left - li.parentElement!.getBoundingClientRect().left,
    );
    if (offset > 0.5) later.push(el);
  }
  return later;
}

test("[TEC-061] the whole home Tech Stack section (divider, header, content) matches the Figma frame pixels", async ({
  page,
}, info) => {
  const w = widthOf(info);
  await seedPublicStack(fx!);
  await openHome(page);
  await expectScreenshotMatchesFigma(page.locator("#stack"), "tech-stack-home-section", {
    maskElements: [
      // The hatch phase depends on the page height above the section (OD-133), as the other home sections.
      ...(await stripeMasks(page)),
      // The pills hug their labels, which Chrome sets a fraction of a pixel narrower or wider than Figma, so every
      // later pill in a row lands on a sub-pixel offset (as the Projects skill pills): those are masked; their box,
      // padding, radius, border, fill, logo or tile, label offsets and the rows they wrap into are the strict
      // layer's (TEC-061). The first pill of each row starts on a whole pixel and is compared.
      ...(await laterPills(page)),
    ],
    // Each row keeps sub-pixel vertical edges (the compared first pill's right edge, the last masked pill's right
    // edge past the 1px mask): measured per width with no extra budget (docs/testing.md), allowed about 15% above.
    extraBudget: PIXEL_EXTRA[w],
  });
});

test("[TEC-087] the home section passes the strict layer in Dark and in the violet accent; pills use no accent colour", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicStack(fx!);
  await openHome(page);
  await setPageTheme(page, "dark", "green");
  await strictSection(page, w, dark);
  await setPageTheme(page, "light", "violet");
  await strictSection(page, w, violet);
  const colours = () =>
    page.evaluate(() => {
      const css = (sel: string) => {
        const s = getComputedStyle(document.querySelector(sel)!);
        return [s.backgroundColor, s.borderTopColor, s.color];
      };
      return [
        css('#stack [data-slot="tech-pill"]'),
        css('#stack [data-slot="tech-pill-monogram"]'),
        css('#stack [data-slot="tech-group-label"]'),
      ];
    });
  const inViolet = await colours();
  await setPageTheme(page, "light", "green");
  expect(await colours()).toEqual(inViolet);
});

test("[TEC-062] pills show the -w128 logo (with the -w256 in the srcset, alt empty) or the monogram tile at 9px / 7px", async ({
  page,
}, info) => {
  once(info);
  await seedPublicStack(fx!);
  await openHome(page);
  const img = pill(page, "React").locator("img");
  await expect(img).toHaveAttribute("alt", "");
  await expect(img).toHaveJSProperty("complete", true);
  expect(await img.evaluate((el) => (el as HTMLImageElement).currentSrc)).toMatch(/-w128\.webp$/);
  expect(await img.getAttribute("srcset")).toMatch(/-w256\.webp \d+w/);
  const tile = (name: string) => pill(page, name).locator('[data-slot="tech-pill-monogram"]');
  for (const [name, text, size] of [
    ["Next.js", "A", "9px"],
    ["Redux", "Rx", "9px"],
    ["REST APIs", "{ }", "7px"],
    ["WebSockets", "WS", "9px"],
  ] as const) {
    await expect(tile(name)).toHaveText(text);
    expect(await tile(name).evaluate((el) => getComputedStyle(el).fontSize), name).toBe(size);
    await expect(tile(name)).toHaveAttribute("aria-hidden", "true");
  }
  await expect(pill(page, "React").locator('[data-slot="tech-pill-monogram"]')).toHaveCount(0);
});

test("[TEC-062] a three-character and a Bengali monogram tile and a long name widen the pill (strict layer, undrawn)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  const long = "Amazon Web Services Elastic Kubernetes Service";
  await seedPublicStack(fx!, [
    {
      name: "Frontend",
      technologies: [
        { name: "Internationalisation", logo: null, monogram: "i18" },
        { name: "বাংলা লিপি", logo: null },
        { name: long, logo: null },
      ],
    },
  ]);
  await openHome(page);
  for (const theme of [light, dark]) {
    await setPageTheme(page, theme.mode, theme.accent);
    await expectMatchesFigma(
      pill(page, "Internationalisation").locator('[data-slot="tech-pill-monogram"]'),
      techPillFigma.monogramNano,
      theme,
    );
    await expectMatchesFigma(
      pill(page, "বাংলা লিপি").locator('[data-slot="tech-pill-monogram"]'),
      // Two wide Bengali graphemes widen the tile past 20 (never clipped, TEC-086); the rest is the drawn tile.
      { ...techPillFigma.monogram, width: undefined },
      theme,
    );
  }
  await expect(pill(page, "বাংলা লিপি").locator('[data-slot="tech-pill-monogram"]')).toHaveText(
    "বাংলি",
  );
  // The long name is printed whole (no ellipsis), inside the content column.
  const label = pill(page, long).locator('[data-slot="tech-pill-label"]');
  await expect(label).toHaveText(long);
  expect(
    await label.evaluate(
      (el) => el.scrollWidth <= el.clientWidth && getComputedStyle(el).textOverflow,
    ),
  ).not.toBe("ellipsis");
  const list = (await slot(page, "tech-group-list").first().boundingBox())!;
  const box = (await pill(page, long).boundingBox())!;
  expect(box.x + box.width).toBeLessThanOrEqual(list.x + list.width + 0.5);
});

test("[TEC-060] the Tech Stack section renders at its layout position and the navbar links it as Stack", async ({
  page,
}, info) => {
  once(info);
  await seedPublicStack(fx!);
  const { db, api } = fx!;
  // The sample roles, projects and education entry fill their tables again (the stack is kept: the sample adds its
  // own only to an empty table), so the section sits among the others.
  await seedSample(db);
  // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
  await clearGithubState(db);
  // The sample testimonials are left out: this test compares Experience, Projects, Stack and Education.
  await fx!.db.delete(testimonials);
  await revalidateExperience(api);
  await revalidateProjects(api);
  await revalidateEducationOrder(api);
  await revalidateTestimonials(api);
  await deleteBlogPosts(db, api);
  await openHome(page);
  // Let's Talk renders last whenever the sample contact content exists (MSG-070, e2e/contact): not this spec's subject.
  const order = () =>
    page.evaluate(() =>
      [...document.querySelectorAll("main > section:not(#contact)")].map((s) => s.id),
    );
  // Default layout (SEC-003): experience, projects, testimonials, github, stack, education, blog, contact (sections
  // without content are skipped).
  expect(await order()).toEqual(["hero", "experience", "projects", "stack", "education"]);
  await expect(page.locator("#stack")).toHaveClass(/scroll-mt-14/);
  await expect(page.locator("#stack h2")).toHaveText("Tech Stack");
  await expect(page.locator('#stack [data-slot="section-header"] p')).toHaveText(
    "Tools and technologies I use to design, build and ship products.",
  );
  await expect(page.locator('[data-slot="home-navbar"] a[href="#stack"]').first()).toHaveText(
    "Stack",
  );
  // Move Stack above Projects in the layout: the page follows.
  const layout = await (await api.get(`${prodOrigin}/api/admin/sections`)).json();
  const sections = layout.sections as { type: string }[];
  const moved = sections.filter((s) => s.type !== "stack");
  moved.splice(
    moved.findIndex((s) => s.type === "projects"),
    0,
    sections.find((s) => s.type === "stack")!,
  );
  try {
    const res = await api.put(`${prodOrigin}/api/admin/sections`, {
      data: { sections: moved, version: layout.version },
    });
    expect(res.ok()).toBe(true);
    // A revalidated `/` may serve the stale copy once while it regenerates (integration: more sections, slower).
    await expect(async () => {
      await openHome(page);
      expect(await order()).toEqual(["hero", "experience", "stack", "projects", "education"]);
    }).toPass({ timeout: 30_000 });
  } finally {
    // Put the original order back even when an assertion above failed: later specs assert the section order.
    const back = await (await api.get(`${prodOrigin}/api/admin/sections`)).json();
    const restored = await api.put(`${prodOrigin}/api/admin/sections`, {
      data: { sections, version: back.version },
    });
    expect(restored.ok(), `restore the layout: ${restored.status()}`).toBe(true);
  }
});

test("[TEC-060] the layout hides the section and its navbar link", async ({ page }, info) => {
  once(info);
  await seedPublicStack(fx!);
  await setStackLayout(fx!.api, {
    title: "Tech Stack",
    intro: "Tools and technologies I use to design, build and ship products.",
    visible: false,
  });
  await openHome(page);
  await expect(page.locator("#stack")).toHaveCount(0);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#stack"]')).toHaveCount(0);
});

test("[TEC-066] with no visible technology the section and its navbar link are skipped", async ({
  page,
}, info) => {
  once(info);
  await seedPublicStack(fx!, [
    { name: "Hidden Group", technologies: [{ name: "Secret Tool", logo: null, visible: false }] },
  ]);
  await openHome(page);
  await expect(page.locator("#stack")).toHaveCount(0);
  await expect(page.locator('[data-slot="home-navbar"] a[href="#stack"]')).toHaveCount(0);
  expect(await page.content()).not.toContain("Secret Tool");
});

test("[TEC-008] a hidden technology and an all-hidden group never reach the home section", async ({
  page,
}, info) => {
  once(info);
  await seedPublicStack(fx!, WITH_HIDDEN);
  await openHome(page);
  await expect(page.locator('#stack [data-slot="tech-group-label"]')).toHaveText([
    "Frontend",
    "Backend & data",
    "Tools & AI",
  ]);
  const html = await page.content();
  for (const hidden of ["Hidden Framework", "Hidden Group", "Secret Tool"])
    expect(html, hidden).not.toContain(hidden);
});

test("[TEC-008] the navbar Stack link follows the visible technologies: it goes when the last visible one is hidden", async ({
  page,
}, info) => {
  once(info);
  await seedPublicStack(fx!, [
    { name: "Frontend", technologies: [{ name: "Hidden A", logo: null, visible: false }] },
    { name: "Backend & data", technologies: [{ name: "Node.js", logo: null, monogram: "Nd" }] },
  ]);
  const link = page.locator('[data-slot="home-navbar"] a[href="#stack"]');
  await openHome(page);
  // A group of hidden technologies does not count; the one visible technology keeps the link.
  await expect(link.first()).toHaveText("Stack");
  // Hide that last visible technology through the admin API: the link goes (the page was loaded first).
  const state = await adminStack(fx!.api);
  const node = state.groups.flatMap((g) => g.technologies).find((t) => t.name === "Node.js")!;
  const hidden = await fx!.api.put(`${prodOrigin}/api/admin/tech-stack/technologies/${node.id}`, {
    data: {
      technology: {
        name: node.name,
        groupId: node.groupId,
        monogram: node.monogram,
        logoKey: node.logoKey,
        visible: false,
      },
      version: node.version,
    },
  });
  expect(hidden.status()).toBe(200);
  await expect
    .poll(
      async () => {
        await page.reload();
        return link.count();
      },
      { timeout: 15_000, intervals: [250, 500, 1000] },
    )
    .toBe(0);
});

test("[TEC-022] the rendered groups and pills equal GET /api/tech-stack (a hidden technology and an all-hidden group in the fixture)", async ({
  page,
  request,
}, info) => {
  once(info);
  await seedPublicStack(fx!, WITH_HIDDEN);
  await openHome(page);
  const rendered = await page.locator('#stack [data-slot="tech-group"]').evaluateAll((els) =>
    els.map((group) => ({
      name: group.querySelector('[data-slot="tech-group-label"]')!.textContent,
      items: [
        ...group.querySelectorAll('[data-slot="tech-group-list"] > [data-slot="tech-pill"]'),
      ].map((li) => {
        const img = li.querySelector("img");
        const src = img ? new URL(img.currentSrc || img.src) : null;
        return {
          name: li.querySelector('[data-slot="tech-pill-label"]')!.textContent,
          monogram: li.querySelector('[data-slot="tech-pill-monogram"]')?.textContent ?? null,
          logoHost: src?.host ?? null,
          logoFile: src?.pathname.split("/").pop() ?? null,
        };
      }),
    })),
  );
  const res = await request.get(`${prodOrigin}/api/tech-stack`);
  expect(res.ok()).toBe(true);
  const api = (await res.json()) as {
    groups: {
      name: string;
      items: { name: string; monogram: string; logo: { url: string; url2x: string } | null }[];
    }[];
  };
  expect(rendered).toEqual(
    api.groups.map((g) => ({
      name: g.name,
      items: g.items.map((i) => ({
        name: i.name,
        // The page shows the tile only without a logo; the API always carries the display monogram.
        monogram: i.logo ? null : i.monogram,
        logoHost: i.logo ? new URL(i.logo.url).host : null,
        logoFile: i.logo ? new URL(i.logo.url).pathname.split("/").pop() : null,
      })),
    })),
  );
  // The fixture's shape is what the comparison relies on: three groups, 18 pills, nothing hidden.
  expect(rendered.map((g) => g.items.length)).toEqual([7, 5, 6]);
  expect(JSON.stringify(api)).not.toContain("Hidden");
});

test("[TEC-063] Show names off: no visible label, the accessible name kept, the pill 38x38 (strict layer, undrawn)", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicStack(fx!, PUBLIC_STACK, { ...PUBLIC_DISPLAY, showNames: false });
  await openHome(page);
  const react = page.locator('#stack [data-slot="tech-pill"]').nth(1);
  await expect(react).toHaveAttribute("title", "React");
  // Visually hidden: a 1px clipped box, still read by assistive technology.
  const label = react.locator('[data-slot="tech-pill-label"]');
  expect((await label.boundingBox())!.width).toBeLessThanOrEqual(1);
  await expect(
    page.getByRole("list", { name: "Frontend" }).getByRole("listitem").nth(1),
  ).toHaveText("React");
  for (const theme of [light, dark]) {
    await setPageTheme(page, theme.mode, theme.accent);
    await expectMatchesFigma(react, techUndrawnFigma.namesOffPill, theme);
    await expectMatchesFigma(
      page.locator('#stack [data-slot="tech-pill"]').first(),
      techUndrawnFigma.namesOffPill,
      theme,
    );
  }
});

test("[TEC-063] Grayscale until hover: logos only, lifted while the group is hovered or holds focus", async ({
  page,
}, info) => {
  once(info);
  await seedPublicStack(fx!, PUBLIC_STACK, { ...PUBLIC_DISPLAY, grayscaleUntilHover: true });
  await openHome(page);
  const logo = pill(page, "React").locator("img");
  const filter = () => logo.evaluate((el) => getComputedStyle(el).filter);
  expect(await filter()).toBe("grayscale(1)");
  expect(
    await pill(page, "Next.js")
      .locator('[data-slot="tech-pill-monogram"]')
      .evaluate((el) => getComputedStyle(el).filter),
  ).toBe("none");
  // Hover on another pill of the group lifts every logo in it.
  await pill(page, "Next.js").hover();
  await expect.poll(filter).toBe("grayscale(0)");
  await page.mouse.move(0, 0);
  await expect.poll(filter).toBe("grayscale(1)");
  // Focus: the group's list takes focus from the keyboard, with the row's outline and no layout shift.
  await expectGroupFocusOutline(page, 0, "Frontend");
  await expect.poll(filter).toBe("grayscale(0)");
  // Another group's logos stay grey.
  expect(
    await pill(page, "Figma")
      .locator("img")
      .evaluate((el) => getComputedStyle(el).filter),
  ).toBe("grayscale(1)");
});

test("[TEC-065] rename, hide, group reorder and Show names reach / without a redeploy (page loaded before each write)", async ({
  page,
}, info) => {
  once(info);
  await seedPublicStack(fx!);
  const { api } = fx!;
  const labels = () => page.locator('#stack [data-slot="tech-pill-label"]').allTextContents();
  const groupLabels = () => page.locator('#stack [data-slot="tech-group-label"]').allTextContents();
  /** Reloads `/` until `read` answers `expected` (bounded): a skipped revalidation keeps the old page. */
  const reloadUntil = async <T>(read: () => Promise<T>, expected: T) => {
    await expect
      .poll(
        async () => {
          await page.reload();
          return read();
        },
        { timeout: 15_000, intervals: [250, 500, 1000] },
      )
      .toEqual(expected);
  };
  await openHome(page);
  expect(await labels()).toContain("React");

  // Rename a technology.
  let state = await adminStack(api);
  const react = state.groups[0]!.technologies.find((t) => t.name === "React")!;
  const input = (t: typeof react) => ({
    name: t.name,
    groupId: t.groupId,
    monogram: t.monogram,
    logoKey: t.logoKey,
    visible: t.visible,
  });
  const renamed = await api.put(`${prodOrigin}/api/admin/tech-stack/technologies/${react.id}`, {
    data: { technology: { ...input(react), name: "React 19" }, version: react.version },
  });
  expect(renamed.status(), await renamed.text()).toBe(200);
  await reloadUntil(
    async () => (await labels()).filter((l) => l.startsWith("React")),
    ["React 19"],
  );

  // Hide it.
  state = await adminStack(api);
  const again = state.groups[0]!.technologies.find((t) => t.name === "React 19")!;
  const hidden = await api.put(`${prodOrigin}/api/admin/tech-stack/technologies/${again.id}`, {
    data: { technology: { ...input(again), visible: false }, version: again.version },
  });
  expect(hidden.status()).toBe(200);
  await reloadUntil(async () => (await labels()).includes("React 19"), false);

  // Reorder the groups.
  state = await adminStack(api);
  const reordered = await api.put(`${prodOrigin}/api/admin/tech-stack/groups/order`, {
    data: { ids: [...state.groups].reverse().map((g) => g.id), version: state.groupsVersion },
  });
  expect(reordered.status()).toBe(200);
  await reloadUntil(groupLabels, ["Tools & AI", "Backend & data", "Frontend"]);

  // Show names off.
  state = await adminStack(api);
  const names = await api.put(`${prodOrigin}/api/admin/tech-stack/settings`, {
    data: { settings: { ...state.settings, showNames: false }, version: state.settingsVersion },
  });
  expect(names.status(), await names.text()).toBe(200);
  await reloadUntil(() => page.locator('#stack [data-slot="tech-pill-label"].sr-only').count(), 17);
});

test("[TEC-066] /stack and /stack/<anything> are not routes (404)", async ({ request }, info) => {
  once(info);
  for (const path of ["/stack", "/stack/x", "/stack/react"]) {
    const res = await request.get(`${prodOrigin}${path}`);
    expect(res.status(), path).toBe(404);
  }
});

test("[TEC-075] the home page's JSON-LD carries no technology name", async ({ page }, info) => {
  once(info);
  await seedPublicStack(fx!);
  // One visible education entry, so `/` carries a JSON-LD block (Education's credentials, the only one on `/`):
  // without it the check below would have nothing to look at.
  await fx!.db.insert(education).values({ ...figmaEducation(), position: 0 });
  await revalidateEducationOrder(fx!.api);
  try {
    await openHome(page);
    await expect(page.locator("#stack")).toBeVisible();
    await expect(page.locator("#education")).toBeVisible();
    const blocks = await page
      .locator('script[type="application/ld+json"]')
      .evaluateAll((els) => els.map((e) => e.textContent ?? ""));
    expect(blocks.length).toBeGreaterThan(0);
    expect(blocks.join("\n")).toContain(figmaEducation().institution);
    const names = PUBLIC_STACK.flatMap((g) => [g.name, ...g.technologies.map((t) => t.name)]);
    for (const block of blocks)
      for (const name of names) expect(block, `JSON-LD mentions ${name}`).not.toContain(name);
  } finally {
    await fx!.db.delete(education);
    await revalidateEducationOrder(fx!.api);
  }
});

test("[TEC-086] the home page with the Tech Stack section passes axe in Light and Dark", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  await seedPublicStack(fx!);
  await openHome(page);
  for (const mode of ["light", "dark"] as const) {
    await setPageTheme(page, mode, "green");
    const { violations } = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa", "best-practice"])
      .analyze();
    expect(violations, `axe ${mode}`).toEqual([]);
  }
});

test("[TEC-086] each group is a list labelled by its label; a Bengali name and monogram render unclipped", async ({
  page,
}, info) => {
  const w = widthOf(info);
  test.skip(w !== 1440 && w !== 390, "1440 and 390");
  const bengali = "বাংলা প্রোগ্রামিং ভাষা";
  await seedPublicStack(fx!, [
    {
      name: "ভাষা ও সরঞ্জাম",
      technologies: [{ name: bengali, logo: null }, ...PUBLIC_STACK[0]!.technologies],
    },
    ...PUBLIC_STACK.slice(1),
  ]);
  await openHome(page);
  for (const name of ["ভাষা ও সরঞ্জাম", "Backend & data", "Tools & AI"])
    await expect(page.getByRole("list", { name })).toBeVisible();
  const first = page.getByRole("list", { name: "ভাষা ও সরঞ্জাম" });
  await expect(first.getByRole("listitem")).toHaveCount(8);
  const item = pill(page, bengali);
  await expect(item.locator('[data-slot="tech-pill-label"]')).toHaveText(bengali);
  for (const sel of ['[data-slot="tech-pill-label"]', '[data-slot="tech-pill-monogram"]']) {
    const clipped = await item
      .locator(sel)
      .evaluate((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight);
    expect(clipped, `${sel} clipped`).toBe(false);
  }
  const label = page.locator('#stack [data-slot="tech-group-label"]').first();
  expect(
    await label.evaluate(
      (el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight,
    ),
  ).toBe(false);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(
    true,
  );
});
