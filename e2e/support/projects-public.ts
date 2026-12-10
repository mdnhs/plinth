import { eq } from "drizzle-orm";
import { expect, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import {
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
  type ProjectSnapshotRow,
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
import type { RichTextDoc } from "../../src/shared/lib/rich-text/types";
import {
  E2E_MEDIA_BASE,
  revalidateEducationOrder,
  revalidateTechStack,
  deleteBlogPosts,
  revalidateTestimonials,
  type PublicFixture,
} from "./experience-public";
import { prodOrigin } from "./servers";
import { clearGithubState } from "./github-fixture";

/*
 * Fixtures of the public Projects e2e specs: the four projects of the Figma frames (Skyvoya, Tripwell, Canvasly,
 * Basketly) with the frames' copy, so cards and the detail page wrap where Figma wraps. `card` is the home and list
 * copy (`2019:1970`); `detail` the detail page copy (`2019:2991`, `2019:3014`). Media resolve against
 * `E2E_MEDIA_BASE`, answered in the browser by `serveE2eMedia`.
 */

const KEY = (id: string) => `uploads/2026/e2e0f16e-0000-4000-8000-${id.padStart(12, "0")}`;

function cover(id: string): Pick<ProjectSnapshotRow, "coverKey" | "coverVariants"> {
  const base = KEY(`7${id.padStart(3, "0")}`);
  return {
    coverKey: `${base}-w1600.webp`,
    coverVariants: [
      { key: `${base}-w480.webp`, width: 480, height: 320 },
      { key: `${base}-w960.webp`, width: 960, height: 640 },
      { key: `${base}-w1600.webp`, width: 1600, height: 1067 },
    ],
  };
}

export const PROJECT_CAPTIONS = [
  "Flight search · Home",
  "Seat selection",
  "Checkout",
  "Mobile app",
  "Booking confirmed",
  "Flight results",
  "Fare calendar",
  "Passenger details",
  "Payment",
  "Trip summary",
  "Boarding pass",
  "Search filters",
  "Account",
  "",
];

function gallery(count: number): ProjectSnapshotRow["gallery"] {
  return PROJECT_CAPTIONS.slice(0, count).map((caption, i) => {
    const base = KEY(`8${String(i + 1).padStart(3, "0")}`);
    return {
      id: `e2e-project-photo-${i + 1}`,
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

const text = (value: string, bold = false) => ({
  type: "text" as const,
  text: value,
  ...(bold ? { marks: [{ type: "bold" as const }] } : {}),
});
const heading = (value: string) => ({
  type: "heading" as const,
  attrs: { level: 2 },
  content: [text(value)],
});
const bullet = (...content: ReturnType<typeof text>[]) => ({
  type: "bulletList" as const,
  content: [{ type: "listItem" as const, content: [{ type: "paragraph" as const, content }] }],
});

/** The detail body of `2019:3014`: "What I built" and "Impact", one bullet each. */
export const DETAIL_DETAILS = {
  type: "doc",
  content: [
    heading("What I built"),
    bullet(
      text(
        "Built an accessible, high-performance airline booking website with Next.js and Tailwind CSS.",
      ),
    ),
    heading("Impact"),
    bullet(
      text("Helped increase user engagement by "),
      text("25%", true),
      text(" through UX improvements and lower bounce rates."),
    ),
  ],
} as unknown as RichTextDoc;

type Copy = "card" | "detail";

/**
 * The four projects of the Figma frames, in order. `photos` is Skyvoya's gallery size (10 in `2019:3022`, 14 for
 * the lightbox frame `2062:13849`).
 */
export function figmaProjects(copy: Copy = "card", photos = 10): ProjectSnapshotRow[] {
  const base = {
    repoUrl: null,
    featured: false,
    details: DETAIL_DETAILS,
    gallery: [],
    metaTitle: "",
    metaDescription: "",
    ogImageKey: null,
    showOnHomepage: true,
    showCaseStudy: true,
    coverPattern: null,
  };
  return [
    {
      ...base,
      ...cover("1"),
      slug: "skyvoya",
      name: "Skyvoya",
      role: "Frontend lead",
      category: "Web apps",
      year: 2025,
      liveUrl: "https://skyvoya.app",
      featured: true,
      summary:
        copy === "card"
          ? "Accessible, high-performance airline booking website built with Next.js and Tailwind CSS, lifting user engagement by 25% through UX improvements."
          : "An accessible, high-performance airline booking website built with Next.js and Tailwind CSS.",
      impact: copy === "card" ? "Accessible booking flow, WCAG AA" : "+25% user engagement",
      stack: ["Next.js", "Tailwind CSS", "Accessibility", "Zustand"],
      gallery: gallery(photos),
    },
    {
      ...base,
      ...cover("2"),
      slug: "tripwell",
      name: "Tripwell",
      role: "Frontend engineer",
      category: "Platforms",
      year: 2025,
      liveUrl: "https://tripwell.app",
      summary:
        copy === "card"
          ? "Full B2C and B2B OTA platforms for flights and hotels with authentication, role-based access control, and real-time booking status, cutting API latency by 15%."
          : "B2C & B2B flight and hotel booking platform",
      impact: "B2C + B2B platforms, flights & hotels",
      stack: ["Next.js", "Zustand", "Tailwind CSS", "Node.js"],
    },
    {
      ...base,
      ...cover("3"),
      slug: "canvasly",
      name: "Canvasly",
      role: "Frontend engineer",
      category: "Plugins",
      year: 2024,
      liveUrl: "https://canvasly.app",
      summary:
        "Web-based image editor plugin with crop, resize, filters, layers, and export, shipped inside Basketly CMS and Basketly Seller Point.",
      impact: "Ships inside Basketly",
      stack: ["Next.js", "Konva", "shadcn/ui", "TypeScript"],
    },
    {
      ...base,
      ...cover("4"),
      slug: "basketly",
      name: "Basketly",
      role: "Frontend engineer",
      category: "Dashboards",
      year: 2023,
      liveUrl: "https://basketly.app",
      summary:
        "CMS and seller-dashboard modules for restaurant, food delivery, and e-commerce operations, covering menus, inventory, and media workflows.",
      impact: "3 product modules, one component kit",
      // The 768 and 390 frames draw this card with two items and "+2": the third does not fit the row there (OD-155).
      stack: ["Dashboards", "Components", "State Mgmt", "React"],
    },
  ];
}

export const PROJECTS_HOME_INTRO =
  "Selected case studies from booking, travel and commerce products.";
export const PROJECTS_LIST_INTRO =
  "Products I have designed and built — from airline booking to OTA platforms and editor plugins.";

/** Sets the homepage layout's projects intro through the API (revalidates `homepage-layout`). */
export async function setProjectsIntro(api: APIRequestContext, intro: string | undefined) {
  const got = await api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET /api/admin/sections: ${got.status()} ${await got.text()}`).toBe(true);
  const layout = await got.json();
  const sections = (layout.sections as { type: string; visible: boolean; intro?: string }[]).map(
    (s) => {
      if (s.type !== "projects") return s;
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

/** Saves the current order unchanged: revalidates the `projects` tag (every public projects page). */
export async function revalidateProjects(api: APIRequestContext) {
  const list = await (await api.get(`${prodOrigin}/api/admin/projects`)).json();
  const res = await api.put(`${prodOrigin}/api/admin/projects/order`, {
    data: {
      ids: (list.items as { id: string }[]).map((i) => i.id),
      version: list.orderVersion,
    },
  });
  expect(res.ok(), `PUT /api/admin/projects/order: ${res.status()}`).toBe(true);
}

/** Removes every project (and its redirects) straight from the database, then revalidates the public pages. */
export async function deleteAllProjects(fx: PublicFixture) {
  await fx.db.delete(projectSlugRedirect).catch(() => {});
  await fx.db.delete(project).catch(() => {});
  await fx.db.delete(projectOrder).catch(() => {});
  await revalidateProjects(fx.api);
}

/**
 * Replaces every project with `projects` (published, in this order) and removes the roles, publishes the sample
 * profile, points the media base at `E2E_MEDIA_BASE` and revalidates the public pages through the API.
 */
export async function seedPublicProjects(
  fx: PublicFixture,
  projects: ProjectSnapshotRow[],
  intro?: string,
) {
  const { db, api } = fx;
  await seed(db);
  await db.delete(experienceSlugRedirect);
  await db.delete(experience);
  await db.delete(experienceOrder);
  await db.delete(profile);
  await db.delete(projectSlugRedirect);
  await db.delete(project);
  await seedSample(db);
  // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
  await clearGithubState(db);
  await db.delete(experience);
  await db.delete(project);
  await db.delete(projectOrder);
  // The sample education entry would add an Education section: these specs compare their own section only.
  await db.delete(education);
  // The sample tech stack would add a Tech Stack section (its technologies cascade with the groups).
  await db.delete(techStackGroups);
  // The sample testimonials would add a Testimonials section (TST-060): these specs compare their own section only.
  await db.delete(testimonials);
  const now = new Date();
  for (const [position, row] of projects.entries()) {
    await db.insert(project).values({
      ...structuredClone(row),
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
  await setProjectsIntro(api, intro);
  await revalidateProjects(api);
  // The role rows are gone: refresh the experience reads too (the order endpoint revalidates them).
  const roles = await (await api.get(`${prodOrigin}/api/admin/experience`)).json();
  const res = await api.put(`${prodOrigin}/api/admin/experience/order`, {
    data: { ids: [], version: roles.orderVersion },
  });
  expect(res.ok(), `PUT /api/admin/experience/order: ${res.status()}`).toBe(true);
  await revalidateEducationOrder(api);
  await revalidateTechStack(api);
  await revalidateTestimonials(api);
  await deleteBlogPosts(db, api);
}

/** Leaves no projects and no storage settings behind (the caches follow through the API). */
export async function clearPublicProjects(fx: PublicFixture) {
  await deleteAllProjects(fx);
  await fx.db
    .update(siteSettings)
    .set({
      storageAccountId: null,
      storageBucket: null,
      storageAccessKeyId: null,
      storagePublicBaseUrl: null,
    })
    .where(eq(siteSettings.id, 1));
  await setProjectsIntro(fx.api, undefined);
  await revalidateProjects(fx.api);
}

/**
 * The stack row as the frames draw it (PRJ-062): one row; Basketly (the fourth card) shows three items and "+1"
 * from 1440 and two items and "+2" at 768 and 390, where the third does not fit (`65:3618`, `65:1722`, `68:1104`).
 */
export async function expectStackRow(cards: Locator, w: number) {
  const basketly = cards.nth(3);
  const narrow = w < 1024;
  await expect(basketly.locator('[data-slot="project-card-tag"]')).toHaveText(
    narrow ? ["Dashboards", "Components"] : ["Dashboards", "Components", "State Mgmt"],
  );
  await expect(basketly.locator('[data-slot="project-card-more"]')).toHaveText(
    narrow ? "+2, State Mgmt, React" : "+1, React",
  );
  const box = (await basketly.boundingBox())!;
  expect(Math.round(box.height), "Basketly card height").toBe(472);
  const row = (await basketly.locator('[data-slot="project-card-tags"]').boundingBox())!;
  expect(Math.round(row.height), "one stack row").toBe(26);
}

/** No horizontal scrolling at this width, also with an 80-character H1 (a long title override or name). */
export async function expectNoHorizontalOverflow(page: Page, heading: Locator) {
  const fits = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(await fits(), "no horizontal overflow").toBe(true);
  await heading.evaluate((el) => {
    el.textContent = "Selected-work ".repeat(5) + "W".repeat(10);
  });
  expect(await fits(), "no horizontal overflow with a long heading").toBe(true);
}
