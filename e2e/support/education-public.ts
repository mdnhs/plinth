import { eq } from "drizzle-orm";
import { expect, type APIRequestContext } from "@playwright/test";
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
} from "../../src/server/db/schema";
import { seed } from "../../src/server/db/seed";
import { seedSample } from "../../src/server/db/seed-sample";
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
 * Fixtures of the public Education e2e specs: the sample entry of the Figma home frames (Westbrook Institute of
 * Technology) with its logo stored as processed variants (resolved against `E2E_MEDIA_BASE`, answered by
 * `serveE2eMedia`) and an empty result, so the card reads as drawn.
 */

export type EducationRow = Omit<
  typeof education.$inferInsert,
  "id" | "position" | "version" | "createdAt" | "updatedAt"
>;

const KEY = (id: string) => `uploads/2026/e2e0f16e-0000-4000-8000-${id.padStart(12, "0")}`;

/** A processed institution logo (`-w128|256`, EDU-011), as the media process route stores it. */
export function educationLogo(id: string): Pick<EducationRow, "logoKey" | "logoVariants"> {
  return {
    logoKey: `${KEY(`6${id.padStart(3, "0")}`)}-w256.webp`,
    logoVariants: [
      { key: `${KEY(`6${id.padStart(3, "0")}`)}-w128.webp`, width: 128, height: 128 },
      { key: `${KEY(`6${id.padStart(3, "0")}`)}-w256.webp`, width: 256, height: 256 },
    ],
  };
}

/** The entry drawn in every home frame (`2019:2531`): BSc, Westbrook, Lisbon, 2019 – 2023, logo, no result. */
export function figmaEducation(): EducationRow {
  return {
    type: "degree",
    degree: "BSc in Computer Science and Engineering",
    institution: "Westbrook Institute of Technology",
    location: "Lisbon, Portugal",
    startYear: 2019,
    endYear: 2023,
    result: "",
    ...educationLogo("1"),
    visible: true,
  };
}

export const EDUCATION_HOME_INTRO = "The formal training behind the work.";

/** Sets the homepage layout's education entry (visible, intro) through the API (revalidates `homepage-layout`). */
export async function setEducationLayout(
  api: APIRequestContext,
  options: { intro?: string; visible?: boolean },
) {
  const got = await api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET /api/admin/sections: ${got.status()}`).toBe(true);
  const layout = await got.json();
  // Unchanged layouts are not saved again (the sections write is rate limited; every test seeds).
  const current = (layout.sections as { type: string; visible: boolean; intro?: string }[]).find(
    (s) => s.type === "education",
  );
  if (current?.visible === (options.visible ?? true) && current?.intro === options.intro) return;
  const sections = (layout.sections as { type: string; visible: boolean; intro?: string }[]).map(
    (s) => {
      if (s.type !== "education") return s;
      const rest = { ...s };
      delete rest.intro;
      return {
        ...rest,
        visible: options.visible ?? true,
        ...(options.intro ? { intro: options.intro } : {}),
      };
    },
  );
  const res = await api.put(`${prodOrigin}/api/admin/sections`, {
    data: { sections, version: layout.version },
  });
  expect(res.ok(), `PUT /api/admin/sections: ${res.status()}`).toBe(true);
}

/** Saves the current experience and projects orders unchanged: revalidates their tags after rows were removed. */
async function revalidateOthers(api: APIRequestContext) {
  for (const path of ["experience", "projects"]) {
    const list = await (await api.get(`${prodOrigin}/api/admin/${path}`)).json();
    const res = await api.put(`${prodOrigin}/api/admin/${path}/order`, {
      data: { ids: (list.items as { id: string }[]).map((i) => i.id), version: list.orderVersion },
    });
    expect(res.ok(), `PUT /api/admin/${path}/order: ${res.status()}`).toBe(true);
  }
}

/**
 * Replaces every entry with `rows` (in this order), removes the roles and projects (only the Education section
 * follows the hero), publishes the sample profile, points the media base at `E2E_MEDIA_BASE`, turns structured data
 * on and revalidates the public pages through the API.
 */
export async function seedPublicEducation(
  fx: PublicFixture,
  rows: EducationRow[],
  intro: string | undefined = EDUCATION_HOME_INTRO,
) {
  const { db, api } = fx;
  await seed(db);
  await db.delete(experienceSlugRedirect);
  await db.delete(experience);
  await db.delete(experienceOrder);
  await db.delete(projectSlugRedirect);
  await db.delete(project);
  await db.delete(projectOrder);
  await db.delete(profile);
  await db.delete(education);
  await seedSample(db);
  // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
  await clearGithubState(db);
  await db.delete(experience);
  await db.delete(project);
  await db.delete(education);
  // The sample tech stack would add a Tech Stack section (its technologies cascade with the groups).
  await db.delete(techStackGroups);
  // The sample testimonials would add a Testimonials section (TST-060): these specs compare their own section only.
  await db.delete(testimonials);
  for (const [position, row] of rows.entries()) {
    await db.insert(education).values({ ...structuredClone(row), position });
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
  await setEducationLayout(api, { intro });
  await setStructuredData(api, true);
  await revalidateOthers(api);
  await revalidateEducationOrder(api);
  await revalidateTechStack(api);
  await revalidateTestimonials(api);
  await deleteBlogPosts(db, api);
}

/** Leaves no entries and no storage settings behind (through the API, so the caches follow). */
export async function clearPublicEducation(fx: PublicFixture) {
  const { db, api } = fx;
  await db.delete(education);
  await db
    .update(siteSettings)
    .set({
      storageAccountId: null,
      storageBucket: null,
      storageAccessKeyId: null,
      storagePublicBaseUrl: null,
    })
    .where(eq(siteSettings.id, 1));
  await setEducationLayout(api, {});
  await setStructuredData(api, true);
  await revalidateEducationOrder(api);
}

/** Sets the SEO "Structured data" switch through the settings API (revalidates `site-settings`, OD-81). */
export async function setStructuredData(api: APIRequestContext, enabled: boolean) {
  const got = await api.get(`${prodOrigin}/api/admin/settings`);
  expect(got.ok(), `GET /api/admin/settings: ${got.status()}`).toBe(true);
  const settings = (await got.json()) as {
    version: number;
    seo: { structuredDataEnabled: boolean };
  };
  if (settings.seo.structuredDataEnabled === enabled) return;
  const res = await api.patch(`${prodOrigin}/api/admin/settings`, {
    data: { version: settings.version, seo: { structuredDataEnabled: enabled } },
  });
  expect(res.ok(), `PATCH /api/admin/settings: ${res.status()} ${await res.text()}`).toBe(true);
}

/** The admin list of entries (id, version, degree, visible) in order, and the order version. */
export async function adminEducation(api: APIRequestContext) {
  const res = await api.get(`${prodOrigin}/api/admin/education`);
  expect(res.ok(), `GET /api/admin/education: ${res.status()}`).toBe(true);
  return (await res.json()) as {
    items: ({ id: string; version: number } & Record<string, unknown>)[];
    orderVersion: number;
  };
}

/** The editable fields of an admin entry (EDU-006), for a `PUT` that changes some of them. */
export function inputOf(item: Record<string, unknown>) {
  const { type, degree, institution, location, startYear, endYear, result, logoKey, visible } =
    item;
  return { type, degree, institution, location, startYear, endYear, result, logoKey, visible };
}
