import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import {
  expect,
  type APIRequestContext,
  type Page,
  type PlaywrightWorkerArgs,
} from "@playwright/test";
import sharp from "sharp";
import { createAuth } from "../../src/features/auth/server/auth";
import { createTestOwner, totp, type TestOwner } from "../../src/features/auth/testing/owner";
import { createDb, type Db } from "../../src/server/db/client";
import {
  blogPost,
  blogPostSlugRedirect,
  education,
  experience,
  experienceOrder,
  experienceSlugRedirect,
  profile,
  project,
  projectOrder,
  projectSlugRedirect,
  siteSettings,
  techStackGroups,
  testimonials,
  user,
  type ExperienceSnapshotRow,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import type { RichTextDoc } from "../../src/shared/lib/rich-text/types";
import { e2eAuthSecret, prodOrigin } from "./servers";
import { clearGithubState } from "./github-fixture";

/*
 * Fixtures of the public Experience e2e specs: the three roles of the Figma page frames (Kestrel Labs, Halcyon
 * Software twice) with the frames' exact copy, so the timeline wraps where Figma wraps. Media resolve against
 * `E2E_MEDIA_BASE` (public media URLs must be https), which `serveE2eMedia` answers in the browser (the test branch
 * has no bucket).
 */

const text = (value: string, bold = false) => ({
  type: "text" as const,
  text: value,
  ...(bold ? { marks: [{ type: "bold" as const }] } : {}),
});
const paragraph = (...content: ReturnType<typeof text>[]) => ({
  type: "paragraph" as const,
  content,
});
const bullets = (...items: ReturnType<typeof text>[][]) => ({
  type: "bulletList" as const,
  content: items.map((content) => ({
    type: "listItem" as const,
    content: [paragraph(...content)],
  })),
});
const heading = (value: string) => ({
  type: "heading" as const,
  attrs: { level: 2 },
  content: [text(value)],
});

const KEY_BULLETS = [
  [
    text("Design "),
    text("frontend architectures", true),
    text(
      " and reusable component systems, driving technical decisions around performance and scalability.",
    ),
  ],
  [
    text("Build AI workflows with coding agents, "),
    text("MCP", true),
    text(", and external tools to automate repetitive engineering tasks and accelerate delivery."),
  ],
  [
    text("Improve code quality and engineering practices through "),
    text("code reviews", true),
    text(" and technical guidance across the team."),
  ],
];

/** The card details of `I2019:1893;27:43`: heading, a paragraph and three bullets. */
export const CARD_DETAILS = {
  type: "doc",
  content: [
    heading("Key contributions"),
    paragraph(
      text("Working across product, design, and engineering to ship reliable features faster."),
    ),
    bullets(...KEY_BULLETS),
  ],
} as unknown as RichTextDoc;

/** The detail page details of `2019:2850`: heading and four bullets. */
export const DETAIL_DETAILS = {
  type: "doc",
  content: [
    heading("Key contributions"),
    bullets(
      [
        text(
          "Own features end-to-end from planning through deployment, translating business requirements into scalable technical solutions.",
        ),
      ],
      ...KEY_BULLETS,
    ),
  ],
} as unknown as RichTextDoc;

const KEY = (id: string) => `uploads/2026/e2e0f16e-0000-4000-8000-${id.padStart(12, "0")}`;

function logo(id: string) {
  return {
    logoKey: `${KEY(id)}-w256.webp`,
    logoVariants: [
      { key: `${KEY(id)}-w128.webp`, width: 128, height: 128 },
      { key: `${KEY(id)}-w256.webp`, width: 256, height: 256 },
    ],
  };
}

export const GALLERY_CAPTIONS = [
  "Sprint planning",
  "Desk setup",
  "Pair programming",
  "Tech talk",
  "Office",
  "Launch day",
  "Retro",
  "Whiteboard",
  "Team lunch",
  "Demo day",
  "Hack week",
  "Offsite",
  "Release",
  "",
];

function gallery(count: number) {
  return GALLERY_CAPTIONS.slice(0, count).map((caption, i) => {
    const base = KEY(`9${String(i + 1).padStart(3, "0")}`);
    return {
      id: `e2e-photo-${i + 1}`,
      key: `${base}-w1600.webp`,
      variants: [
        { key: `${base}-w480.webp`, width: 480, height: 320 },
        { key: `${base}-w960.webp`, width: 960, height: 640 },
        { key: `${base}-w1600.webp`, width: 1600, height: 1067 },
      ],
      width: 1600,
      height: 1067,
      caption,
    };
  });
}

type Role = ExperienceSnapshotRow;

/** The three roles of the Figma frames, newest first. `details` picks the card or the detail page copy. */
export function figmaRoles(details: "card" | "detail" = "card", photos = 14): Role[] {
  const base = {
    location: "Lisbon, Portugal",
    employmentType: "full-time" as const,
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showDetailsLink: true,
  };
  return [
    {
      ...base,
      ...logo("1"),
      slug: "kestrel-labs",
      role: "Software Engineer",
      company: "Kestrel Labs",
      startMonth: "2026-08",
      endMonth: null,
      isCurrent: true,
      summary:
        "Own features end-to-end from planning through deployment, translating business requirements into scalable technical solutions.",
      details: details === "card" ? CARD_DETAILS : DETAIL_DETAILS,
      skills: [
        "Next.js",
        "TypeScript",
        "Design Systems",
        "Frontend Architecture",
        "MCP",
        "Claude Code",
        "AI Agents",
        "Code Review",
      ],
      gallery: gallery(photos),
    },
    {
      ...base,
      ...logo("2"),
      slug: "halcyon-software",
      role: "Software Engineer",
      company: "Halcyon Software",
      startMonth: "2025-07",
      endMonth: "2026-08",
      isCurrent: false,
      summary:
        "Developed B2C and B2B applications with React, Next.js, TypeScript, and Node.js, covering REST APIs, authentication and authorization, and real-time features over WebSockets.",
      details: CARD_DETAILS,
      skills: [
        "React",
        "Next.js",
        "TypeScript",
        "Node.js",
        "REST APIs",
        "GraphQL",
        "WebSockets",
        "PostgreSQL",
        "GitHub Actions",
        "MCP",
      ],
    },
    {
      ...base,
      logoKey: null,
      logoVariants: [],
      slug: "halcyon-software-2",
      role: "Jr. Software Engineer",
      company: "Halcyon Software",
      startMonth: "2022-10",
      endMonth: "2025-06",
      isCurrent: false,
      summary:
        "Built responsive, accessible web interfaces with React.js, Next.js, and TypeScript, translating Figma designs into reusable UI components, and helped migrate a legacy codebase to TypeScript.",
      details: CARD_DETAILS,
      skills: ["React", "Next.js", "TypeScript", "Redux", "Zustand", "Tailwind CSS", "REST APIs"],
    },
  ];
}

/** The storage public base URL of these specs: https (public media URLs must be), answered by page.route. */
export const E2E_MEDIA_BASE = "https://e2e-media.example.test";

export const HOME_INTRO = "Where I’ve worked and what I shipped there.";
export const LIST_INTRO =
  "Nearly four years building production B2C and B2B web applications with React, Next.js, and TypeScript.";

const ip = () => `10.97.${randomBytes(1)[0]! % 250}.${randomBytes(1)[0]! % 250}`;

export type PublicFixture = {
  db: Db;
  owner: TestOwner;
  api: APIRequestContext;
  close: () => Promise<void>;
};

/** A signed-in owner API context on the production server and a test-branch connection. */
export async function openFixture(
  playwright: PlaywrightWorkerArgs["playwright"],
  testUrl: string,
): Promise<PublicFixture> {
  const { db, pool } = createDb(testUrl);
  const auth = createAuth({
    db,
    secret: e2eAuthSecret,
    baseURL: prodOrigin,
    trustedOrigins: [prodOrigin],
    production: false,
  });
  const owner = await createTestOwner(auth);
  const headers = { origin: prodOrigin, "x-forwarded-for": ip() };
  // One context signs in and makes every later admin call (it holds the session cookie); each call carries the
  // origin (CSRF check) and a per-run client address (rate-limit bucket).
  const signer = await playwright.request.newContext();
  const signedIn = await signer.post(`${prodOrigin}/api/auth/sign-in/email`, {
    headers,
    data: { email: owner.email, password: owner.password },
  });
  expect(signedIn.ok(), `sign-in: ${signedIn.status()} ${await signedIn.text()}`).toBe(true);
  const verified = await signer.post(`${prodOrigin}/api/auth/two-factor/verify-totp`, {
    headers,
    data: { code: totp(owner.secret) },
  });
  expect(verified.ok(), `verify: ${verified.status()} ${await verified.text()}`).toBe(true);

  // extraHTTPHeaders would drop the session cookie here, so every call gets the headers itself.
  type Options = Parameters<APIRequestContext["post"]>[1];
  const withHeaders = (o: Options = {}): Options => ({
    ...o,
    headers: { ...headers, ...o.headers },
  });
  const api = {
    get: (url: string, o?: Options) => signer.get(url, withHeaders(o)),
    post: (url: string, o?: Options) => signer.post(url, withHeaders(o)),
    put: (url: string, o?: Options) => signer.put(url, withHeaders(o)),
    patch: (url: string, o?: Options) => signer.patch(url, withHeaders(o)),
    delete: (url: string, o?: Options) => signer.delete(url, withHeaders(o)),
    // The signed-in owner's cookies, for a browser context that opens an admin page.
    storageState: () => signer.storageState(),
  } as unknown as APIRequestContext;
  return {
    db,
    owner,
    api,
    close: async () => {
      await signer.dispose();
      await db.delete(user).where(eq(user.id, owner.id));
      await pool.end();
    },
  };
}

/** Sets the homepage layout's experience intro through the API (revalidates `homepage-layout`). */
export async function setExperienceIntro(api: APIRequestContext, intro: string | undefined) {
  const layout = await (await api.get(`${prodOrigin}/api/admin/sections`)).json();
  const sections = (layout.sections as { type: string; visible: boolean; intro?: string }[]).map(
    (s) => {
      if (s.type !== "experience") return s;
      const rest = { ...s };
      delete rest.intro;
      return { ...rest, visible: true, ...(intro ? { intro } : {}) };
    },
  );
  const res = await api.put(`${prodOrigin}/api/admin/sections`, {
    data: { sections, version: layout.version },
  });
  expect(res.ok(), `PUT /api/admin/sections: ${res.status()}`).toBe(true);
}

/** Saves the current order unchanged: revalidates the `experience` and `profile` tags (the public pages). */
export async function revalidateExperience(api: APIRequestContext) {
  const list = await (await api.get(`${prodOrigin}/api/admin/experience`)).json();
  const res = await api.put(`${prodOrigin}/api/admin/experience/order`, {
    data: {
      ids: (list.items as { id: string }[]).map((i) => i.id),
      version: list.orderVersion,
    },
  });
  expect(res.ok(), `PUT /api/admin/experience/order: ${res.status()}`).toBe(true);
}

/**
 * Replaces every role with `roles` (published, in this order), publishes the sample profile, points the media base
 * at `/e2e-media` and revalidates the public pages through the API.
 */
export async function seedPublicExperience(fx: PublicFixture, roles: Role[], intro?: string) {
  const { db, api } = fx;
  await seed(db);
  await db.delete(experienceSlugRedirect);
  await db.delete(experience);
  await db.delete(profile);
  await seedSample(db);
  // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
  await clearGithubState(db);
  await db.delete(experience);
  await db.delete(experienceOrder);
  // The sample projects would add a Projects section to the home page: these specs compare Experience only.
  await db.delete(projectSlugRedirect);
  await db.delete(project);
  await db.delete(projectOrder);
  // The sample education entry would add an Education section: these specs compare their own section only.
  await db.delete(education);
  // The sample tech stack would add a Tech Stack section (its technologies cascade with the groups).
  await db.delete(techStackGroups);
  // The sample testimonials would add a Testimonials section (TST-060): these specs compare their own section only.
  await db.delete(testimonials);
  const now = new Date();
  for (const [position, role] of roles.entries()) {
    await db.insert(experience).values({
      ...structuredClone(role),
      detailsText: "",
      status: "published",
      position,
      publishedAt: now,
      updatedAt: now,
    });
  }
  await db
    .update(siteSettings)
    .set({
      storageAccountId: "e2e-account",
      storageBucket: "e2e-bucket",
      storageAccessKeyId: "e2e-key",
      storagePublicBaseUrl: E2E_MEDIA_BASE,
    })
    .where(eq(siteSettings.id, 1));
  await setExperienceIntro(api, intro);
  await revalidateExperience(api);
  await revalidateProjectsOrder(api);
  await revalidateEducationOrder(api);
  await revalidateTechStack(api);
  await revalidateTestimonials(api);
  await deleteBlogPosts(db, api);
}

/** Saves the (empty) education order: revalidates the `education` tag after the rows were removed. */
export async function revalidateEducationOrder(api: APIRequestContext) {
  const got = await api.get(`${prodOrigin}/api/admin/education`);
  expect(got.ok(), `GET /api/admin/education: ${got.status()} ${await got.text()}`).toBe(true);
  const list = await got.json();
  const res = await api.put(`${prodOrigin}/api/admin/education/order`, {
    data: { ids: (list.items as { id: string }[]).map((i) => i.id), version: list.orderVersion },
  });
  expect(res.ok(), `PUT /api/admin/education/order: ${res.status()}`).toBe(true);
}

/**
 * Saves the current (usually empty) tech stack group order: revalidates the `tech-stack` tag after the groups were
 * deleted straight from the database, so a cached `/` drops its Tech Stack section (Task 3 review minor 5).
 */
export async function revalidateTechStack(api: APIRequestContext) {
  const got = await api.get(`${prodOrigin}/api/admin/tech-stack`);
  expect(got.ok(), `GET /api/admin/tech-stack: ${got.status()} ${await got.text()}`).toBe(true);
  const stack = (await got.json()) as { groups: { id: string }[]; groupsVersion: number };
  const res = await api.put(`${prodOrigin}/api/admin/tech-stack/groups/order`, {
    data: { ids: stack.groups.map((g) => g.id), version: stack.groupsVersion },
  });
  expect(res.ok(), `PUT /api/admin/tech-stack/groups/order: ${res.status()}`).toBe(true);
}

/**
 * Saves the current (usually empty) testimonials order: revalidates the `testimonials` tag after the rows were deleted
 * straight from the database, so a cached `/` drops its Testimonials section (TST-060).
 */
export async function revalidateTestimonials(api: APIRequestContext) {
  const got = await api.get(`${prodOrigin}/api/admin/testimonials`);
  expect(got.ok(), `GET /api/admin/testimonials: ${got.status()} ${await got.text()}`).toBe(true);
  const list = (await got.json()) as { items: { id: string }[]; orderVersion: number };
  const res = await api.put(`${prodOrigin}/api/admin/testimonials/order`, {
    data: { ids: list.items.map((i) => i.id), version: list.orderVersion },
  });
  expect(res.ok(), `PUT /api/admin/testimonials/order: ${res.status()}`).toBe(true);
}

/**
 * Deletes every blog post (the sample seed writes them) and revalidates `site-settings`, a tag of every public blog
 * read (`getBlogHome` and the Blog presence), so a cached `/` drops its Blog section. Integration (2026-12-08): the
 * other slices' public specs compare their own sections only, as for the sample testimonials. A settings save, not a
 * draft delete: deleting a never-public post does not revalidate `blog` (BLG-007).
 */
export async function deleteBlogPosts(db: Db, api: APIRequestContext) {
  await db.delete(blogPostSlugRedirect);
  await db.delete(blogPost);
  const got = await api.get(`${prodOrigin}/api/admin/settings`);
  expect(got.ok(), `GET /api/admin/settings: ${got.status()}`).toBe(true);
  const settings = (await got.json()) as {
    version: number;
    seo: { structuredDataEnabled: boolean };
  };
  const res = await api.patch(`${prodOrigin}/api/admin/settings`, {
    data: {
      version: settings.version,
      seo: { structuredDataEnabled: settings.seo.structuredDataEnabled },
    },
  });
  expect(res.ok(), `PATCH /api/admin/settings: ${res.status()} ${await res.text()}`).toBe(true);
}

/** Saves the (empty) projects order: revalidates the `projects` tag after the rows were removed. */
async function revalidateProjectsOrder(api: APIRequestContext) {
  const list = await (await api.get(`${prodOrigin}/api/admin/projects`)).json();
  const res = await api.put(`${prodOrigin}/api/admin/projects/order`, {
    data: { ids: (list.items as { id: string }[]).map((i) => i.id), version: list.orderVersion },
  });
  expect(res.ok(), `PUT /api/admin/projects/order: ${res.status()}`).toBe(true);
}

/** Leaves no roles and no storage settings behind (through the API, so the caches follow). */
export async function clearPublicExperience(fx: PublicFixture) {
  const { db, api } = fx;
  await db.delete(experienceSlugRedirect).catch(() => {});
  const list = await (await api.get(`${prodOrigin}/api/admin/experience`)).json();
  for (const item of list.items as { id: string; version: number }[]) {
    await api.delete(`${prodOrigin}/api/admin/experience/${item.id}`, {
      data: { version: item.version },
    });
  }
  await db
    .update(siteSettings)
    .set({
      storageAccountId: null,
      storageBucket: null,
      storageAccessKeyId: null,
      storagePublicBaseUrl: null,
    })
    .where(eq(siteSettings.id, 1));
  await setExperienceIntro(api, undefined);
  await revalidateExperience(api);
}

let media: Buffer | undefined;

/** Answers `E2E_MEDIA_BASE` with a flat grey image (logos and photos; both are masked in the pixel layer). */
export async function serveE2eMedia(page: Page) {
  media ??= await sharp({
    create: { width: 480, height: 320, channels: 3, background: "#a1a1aa" },
  })
    .png()
    .toBuffer();
  await page.route(`${E2E_MEDIA_BASE}/**`, (route) =>
    route.fulfill({ status: 200, contentType: "image/png", body: media! }),
  );
}

/** The pages of this slice render a static theme: switch the `<html>` attributes in place for Dark / accents. */
export async function setPageTheme(page: Page, mode: "light" | "dark", accent: string) {
  await page.evaluate(
    ([m, a]) => {
      document.documentElement.classList.toggle("dark", m === "dark");
      document.documentElement.dataset.accent = a;
    },
    [mode, accent] as const,
  );
}

/** The visible page stripes (from lg): masked in full-page pixel comparisons (OD-133, hatch angle per frame). */
export async function stripeMasks(page: Page) {
  return page.locator('[data-slot^="page-stripe-"]').filter({ visible: true }).all();
}

/** Strict check of the page stripes (Figma `Background / side stripes`): x, 28 wide, full height, fill, border. */
export async function expectPageStripes(page: Page, viewportWidth: number) {
  const left = page.locator('[data-slot="page-stripe-left"]');
  const right = page.locator('[data-slot="page-stripe-right"]');
  if (viewportWidth < 1024) {
    await expect(left).toBeHidden();
    await expect(right).toBeHidden();
    return;
  }
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  for (const [strip, x, border] of [
    [left, (viewportWidth - 896) / 2 - 28, "borderLeftWidth"],
    [right, (viewportWidth + 896) / 2, "borderRightWidth"],
  ] as const) {
    const box = (await strip.boundingBox())!;
    expect([Math.round(box.x), Math.round(box.width)]).toEqual([x, 28]);
    expect(Math.round(box.height)).toBe(pageHeight);
    const style = await strip.evaluate((el, side) => {
      const s = getComputedStyle(el);
      return { width: s[side as "borderLeftWidth"], bg: s.backgroundColor };
    }, border);
    expect(style.width).toBe("1px");
    const muted = await page.evaluate(() => {
      const probe = document.createElement("div");
      probe.className = "bg-muted";
      document.body.append(probe);
      const value = getComputedStyle(probe).backgroundColor;
      probe.remove();
      return value;
    });
    expect(style.bg).toBe(muted);
  }
}

/**
 * Masks for the page navbar row (OD-109): Figma draws Resume and Contact Me (Nav actions 244x40, 176x40 at 390;
 * 14 from the row top, right-aligned at the row padding) and an avatar photo; the e2e owner has neither a resume
 * nor a photo, so those boxes are masked (an invisible element is placed over Figma's actions box).
 */
export async function navbarMasks(page: Page) {
  const row = page.locator('[data-slot="home-top-bar-row"]');
  if (!(await row.isVisible())) return [];
  await page.evaluate(() => {
    document.querySelector('[data-e2e="nav-actions-mask"]')?.remove();
    const row = document.querySelector('[data-slot="home-top-bar-row"]')!;
    const r = row.getBoundingClientRect();
    const pad = Number.parseFloat(getComputedStyle(row).paddingRight);
    const width = window.innerWidth < 768 ? 176 : 244;
    const mask = document.createElement("div");
    mask.dataset.e2e = "nav-actions-mask";
    Object.assign(mask.style, {
      position: "absolute",
      left: `${r.right - pad - width + window.scrollX}px`,
      top: `${r.top + 14 + window.scrollY}px`,
      width: `${width}px`,
      height: "40px",
      opacity: "0",
      pointerEvents: "none",
    });
    document.body.append(mask);
  });
  return [
    page.locator('[data-e2e="nav-actions-mask"]'),
    page.locator('[data-slot="home-top-bar-avatar"]'),
  ];
}
