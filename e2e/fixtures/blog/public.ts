// The public blog fixture (Blog plan Task 6): the drawn sample of `/blog` (`63:962`: six posts with their dates,
// reading times and the four drawn chips, the first pinned) from `SAMPLE_BLOG_POSTS`, plus one older post so the list
// has the drawn "Page 1 of 2", the sample profile ("Alex Rivera"), the sample section intros (`SAMPLE_BLOG_SECTION`),
// the UTC site zone (the drawn dates read as drawn) and media under `E2E_MEDIA_BASE`. The other content slices are
// emptied so the home page shows the Blog section alone. Reading times come from body word counts (BLG-011).
import { asc, eq } from "drizzle-orm";
import { expect, type APIRequestContext } from "@playwright/test";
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
  type BlogPostSnapshotRow,
} from "../../../src/server/db/schema";
import { seed } from "../../../src/server/db/seed";
import {
  SAMPLE_BLOG_POSTS,
  SAMPLE_BLOG_SECTION,
  seedSample,
} from "../../../src/server/db/seed-sample";
import { countWords } from "../../../src/features/blog/lib/format";
import { toPlainText } from "../../../src/shared/lib/rich-text/plain-text";
import type { RichTextDoc } from "../../../src/shared/lib/rich-text/types";
import {
  E2E_MEDIA_BASE,
  revalidateEducationOrder,
  type PublicFixture,
} from "../../support/experience-public";
import { setStructuredData } from "../../support/education-public";
import { prodOrigin } from "../../support/servers";
import { bodyOf } from "./admin";
import { clearGithubState } from "../../support/github-fixture";

export const SAMPLE = SAMPLE_BLOG_POSTS;
export const FIRST = SAMPLE_BLOG_POSTS[0]!;
/** The seventh (older) post: page 2 of All. */
export const OLDER = {
  slug: "notes-on-a-first-design-review",
  title: "Notes on a first design review",
  excerpt: "What a first review of a new component library taught us about naming and scope.",
  publishedAt: "2026-05-02T12:00:00.000Z",
};

/** The drawn article of `63:853` alone (the first four blocks of the first sample post; its word count stays the
 * full body's, so the meta reads the drawn "6 min read"). */
export const DRAWN_ARTICLE: RichTextDoc = {
  type: "doc",
  content: (FIRST.body as RichTextDoc).content.slice(0, 4),
} as RichTextDoc;

const stats = (body: RichTextDoc) => {
  const bodyText = toPlainText(body, 100_000);
  return { bodyText, wordCount: countWords(bodyText) };
};

function columns(sample: BlogPostSnapshotRow & { minutes?: number; publishedAt?: string }) {
  const copy: Partial<typeof sample> = structuredClone(sample);
  delete copy.minutes;
  delete copy.publishedAt;
  delete copy.publishDate;
  return copy as Omit<BlogPostSnapshotRow, "publishDate">;
}

export type ExtraPost = {
  slug: string;
  title: string;
  status: "published" | "scheduled" | "draft";
  /** Published: the date shown; scheduled: the time it comes due. */
  at?: Date;
  showOnHomepage?: boolean;
  tags?: string[];
  body?: RichTextDoc;
  excerpt?: string;
};

export type PublicBlogOptions = {
  /** The first post's body is the drawn article alone (the post page frames; 1 min read). */
  drawnArticle?: boolean;
  /** No posts at all (BLG-066). */
  empty?: boolean;
  /** Without the seventh post (one page). */
  noOlder?: boolean;
  extra?: ExtraPost[];
  /** The homepage layout's blog entry. */
  section?: { visible?: boolean; intro?: string; listIntro?: string };
  /** The SEO "Structured data" switch (BLG-076). */
  structuredData?: boolean;
};

/** Sets the layout's blog entry through the API (revalidates `homepage-layout`). */
export async function setBlogSection(
  api: APIRequestContext,
  entry: { visible?: boolean; intro?: string; listIntro?: string } = {},
) {
  const got = await api.get(`${prodOrigin}/api/admin/sections`);
  expect(got.ok(), `GET /api/admin/sections: ${got.status()}`).toBe(true);
  const layout = await got.json();
  const current = (layout.sections as Record<string, unknown>[]).find((s) => s.type === "blog");
  // Unchanged: no write (the in-memory API limiter allows 120 requests a minute per client).
  if (
    current &&
    current.visible === (entry.visible ?? true) &&
    (current.intro ?? undefined) === (entry.intro || undefined) &&
    (current.listIntro ?? undefined) === (entry.listIntro || undefined)
  )
    return;
  const sections = (layout.sections as Record<string, unknown>[]).map((s) => {
    if (s.type !== "blog") return s;
    const rest = { ...s };
    delete rest.intro;
    delete rest.listIntro;
    return {
      ...rest,
      visible: entry.visible ?? true,
      ...(entry.intro ? { intro: entry.intro } : {}),
      ...(entry.listIntro ? { listIntro: entry.listIntro } : {}),
    };
  });
  const res = await api.put(`${prodOrigin}/api/admin/sections`, {
    data: { sections, version: layout.version },
  });
  expect(res.ok(), `PUT /api/admin/sections: ${res.status()} ${await res.text()}`).toBe(true);
}

type AdminItem = { id: string; version: number; title: string; status: string };

/** Every post as the admin list has it. */
export async function adminPosts(api: APIRequestContext): Promise<AdminItem[]> {
  const res = await api.get(`${prodOrigin}/api/admin/blog?tab=all`);
  expect(res.ok(), `GET /api/admin/blog: ${res.status()}`).toBe(true);
  const items: AdminItem[] = [];
  let body = await res.json();
  items.push(...body.items);
  while (body.nextCursor) {
    const next = await api.get(`${prodOrigin}/api/admin/blog?tab=all&cursor=${body.nextCursor}`);
    body = await next.json();
    items.push(...body.items);
  }
  return items;
}

/**
 * Revalidates the `blog` tag through the API with one write: publishes the oldest published post again (no draft, so
 * its content and date stay; `commitAndRevalidate([blog])`). The post is found in the database, not through the admin
 * list, to stay inside the API's per-client request budget.
 */
export async function revalidateBlog(fx: PublicFixture) {
  const { db, api } = fx;
  const [target] = await db
    .select({ id: blogPost.id, version: blogPost.version })
    .from(blogPost)
    .where(eq(blogPost.status, "published"))
    .orderBy(asc(blogPost.publishedAt))
    .limit(1);
  if (!target) {
    // No published post to touch: create and delete a throwaway draft (delete revalidates too).
    const created = await api.post(`${prodOrigin}/api/admin/blog`);
    expect(created.status(), `create: ${created.status()}`).toBe(201);
    const { post } = await created.json();
    const res = await api.delete(`${prodOrigin}/api/admin/blog/${post.id}`, {
      data: { version: post.version },
    });
    expect(res.ok(), `DELETE draft: ${res.status()}`).toBe(true);
    return;
  }
  const res = await api.post(`${prodOrigin}/api/admin/blog/${target.id}/publish`, {
    data: { version: target.version },
  });
  expect(res.ok(), `republish: ${res.status()} ${await res.text()}`).toBe(true);
}

/** Replaces every post with the public fixture and revalidates the public pages through the API. */
export async function seedPublicBlog(fx: PublicFixture, options: PublicBlogOptions = {}) {
  const { db, api } = fx;
  await seed(db);
  await db.delete(experienceSlugRedirect);
  await db.delete(experience);
  await db.delete(profile);
  await db.delete(blogPostSlugRedirect);
  await db.delete(blogPost);
  await seedSample(db);
  // The sample GitHub handle and calendar would add a GitHub section and the third hero stat (GHB-090).
  await clearGithubState(db);
  // Only the Blog section on the home page.
  await db.delete(experience);
  await db.delete(experienceOrder);
  await db.delete(projectSlugRedirect);
  await db.delete(project);
  await db.delete(projectOrder);
  await db.delete(education);
  await db.delete(techStackGroups);
  // The sample testimonials would add a Testimonials section (integration, 2026-12-08); the `site-settings` flip below
  // revalidates their public read too.
  await db.delete(testimonials);
  // The sample draft is not part of the public fixture's own rows (visibility cases add theirs).
  await db.delete(blogPost).where(eq(blogPost.status, "draft"));
  if (options.empty) await db.delete(blogPost);
  if (options.drawnArticle) {
    await db
      .update(blogPost)
      // The drawn meta reads "6 min read" for this short article: keep the stored word count of the full sample body
      // (a stored column, as a published post's count), so the meta matches the frames; only the body is cut.
      .set({ body: DRAWN_ARTICLE, bodyText: stats(DRAWN_ARTICLE).bodyText })
      .where(eq(blogPost.slug, FIRST.slug));
  }
  if (!options.empty && !options.noOlder) {
    const body = bodyOf(500, "review");
    await db.insert(blogPost).values({
      slug: OLDER.slug,
      title: OLDER.title,
      excerpt: OLDER.excerpt,
      body,
      ...stats(body),
      tags: [],
      coverVariants: [],
      status: "published",
      publishedAt: new Date(OLDER.publishedAt),
      firstPublishedAt: new Date(OLDER.publishedAt),
      updatedAt: new Date(OLDER.publishedAt),
    });
  }
  for (const extra of options.extra ?? []) {
    const body = extra.body ?? bodyOf(300, "extra");
    const values = {
      ...columns({
        ...SAMPLE[1]!,
        slug: extra.slug,
        title: extra.title,
        excerpt: extra.excerpt ?? `${extra.title} excerpt.`,
        tags: extra.tags ?? [],
        pinned: false,
        showOnHomepage: extra.showOnHomepage ?? true,
        coverKey: null,
        coverVariants: [],
        body,
      }),
      ...stats(body),
    };
    const at = extra.at ?? new Date();
    if (extra.status === "draft") {
      await db.insert(blogPost).values({
        slug: extra.slug,
        status: "draft",
        body: { type: "doc", content: [{ type: "paragraph" }] },
        draft: { ...values, publishDate: null, wordCount: values.wordCount },
        draftUpdatedAt: new Date(),
      });
    } else {
      await db.insert(blogPost).values({
        ...values,
        status: extra.status,
        publishedAt: at,
        scheduledAt: extra.status === "scheduled" ? at : null,
        firstPublishedAt: extra.status === "published" ? at : null,
        updatedAt: at,
      });
    }
  }
  const wanted = {
    timeZone: "UTC",
    storageAccountId: "e2e-account",
    storageBucket: "e2e-bucket",
    storageAccessKeyId: "e2e-key",
    storagePublicBaseUrl: E2E_MEDIA_BASE,
  };
  const [before] = await db
    .select({
      timeZone: siteSettings.timeZone,
      storageAccountId: siteSettings.storageAccountId,
      storageBucket: siteSettings.storageBucket,
      storageAccessKeyId: siteSettings.storageAccessKeyId,
      storagePublicBaseUrl: siteSettings.storagePublicBaseUrl,
    })
    .from(siteSettings)
    .where(eq(siteSettings.id, 1));
  const settingsChanged = Object.entries(wanted).some(
    ([key, value]) => (before as Record<string, unknown> | undefined)?.[key] !== value,
  );
  if (settingsChanged) await db.update(siteSettings).set(wanted).where(eq(siteSettings.id, 1));
  await setBlogSection(api, {
    intro: SAMPLE_BLOG_SECTION.intro,
    listIntro: SAMPLE_BLOG_SECTION.listIntro,
    ...options.section,
  });
  // The zone and the media base are written straight to the database: when they changed, flipping the "Structured
  // data" switch through the settings API revalidates `site-settings`; it ends as asked (on by default).
  const structured = options.structuredData ?? true;
  if (settingsChanged) await setStructuredData(api, !structured);
  await setStructuredData(api, structured);
  await revalidateBlog(fx);
  // Once per fixture: the sample profile and the emptied slices were written straight to the database; the experience
  // order PUT refreshes `experience` and `profile`, the projects and education orders their (now empty) sections.
  if (!refreshed.has(fx)) {
    refreshed.add(fx);
    for (const kind of ["experience", "projects"] as const) {
      const list = await (await api.get(`${prodOrigin}/api/admin/${kind}`)).json();
      const res = await api.put(`${prodOrigin}/api/admin/${kind}/order`, {
        data: { ids: [], version: list.orderVersion },
      });
      expect(res.ok(), `PUT /api/admin/${kind}/order: ${res.status()}`).toBe(true);
    }
    await revalidateEducationOrder(api);
  }
}

const refreshed = new WeakSet<PublicFixture>();

/** Leaves the sample blog, no storage settings and the default section copy behind. */
export async function clearPublicBlog(fx: PublicFixture) {
  await fx.db
    .update(siteSettings)
    .set({
      storageAccountId: null,
      storageBucket: null,
      storageAccessKeyId: null,
      storagePublicBaseUrl: null,
    })
    .where(eq(siteSettings.id, 1));
  await setStructuredData(fx.api, false);
  await setStructuredData(fx.api, true);
  await setBlogSection(fx.api, {});
  await revalidateBlog(fx).catch(() => {});
}

/** `GET /api/blog` (public). */
export async function publicList(api: APIRequestContext, query = "") {
  const res = await api.get(`${prodOrigin}/api/blog${query}`);
  expect(res.ok(), `GET /api/blog${query}: ${res.status()}`).toBe(true);
  return res.json();
}
