// The admin-drawn blog (Admin v2 — Blog `98:3032`, Write post `98:3312`): 5 published posts (the first pinned) and the
// never-published draft "Zustand vs Redux for a booking flow" (no excerpt, edited 3 hours ago, 2 min read) with the
// drawn Search & sharing values. Reading times come from the body word counts (BLG-011), never from an override.
import { eq } from "drizzle-orm";
import type { Db } from "../../../src/server/db/client";
import {
  blogPost,
  blogPostSlugRedirect,
  siteSettings,
  type BlogPostSnapshotRow,
} from "../../../src/server/db/schema";
import { SAMPLE_BLOG_DRAFT, SAMPLE_BLOG_POSTS } from "../../../src/server/db/seed-sample";
import { countWords } from "../../../src/features/blog/lib/format";
import { toPlainText } from "../../../src/shared/lib/rich-text/plain-text";
import type { RichTextDoc } from "../../../src/shared/lib/rich-text/types";

export const DRAFT_TITLE = "Zustand vs Redux for a booking flow";
export const DRAFT_META_TITLE = "Zustand vs Redux for a booking flow · Alex Rivera";
export const DRAFT_META_DESCRIPTION =
  "Why we split Tripwell’s booking flow into small Zustand stores, and the two things that stayed in Redux.";

const stats = (body: RichTextDoc) => {
  const bodyText = toPlainText(body, 100_000);
  return { bodyText, wordCount: countWords(bodyText) };
};

function snapshot(value: BlogPostSnapshotRow & { minutes?: number; publishedAt?: string }) {
  const copy = structuredClone(value) as Partial<typeof value>;
  delete copy.minutes;
  delete copy.publishedAt;
  return copy as BlogPostSnapshotRow;
}

/** Published columns of a snapshot (no `publishDate`, which lives only in the draft). */
function columns(value: BlogPostSnapshotRow) {
  const copy: Partial<BlogPostSnapshotRow> = { ...value };
  delete copy.publishDate;
  return copy as Omit<BlogPostSnapshotRow, "publishDate">;
}

/** A short published post body of about `words` words. */
export function bodyOf(words: number, text = "word"): RichTextDoc {
  return {
    type: "doc",
    content: [
      {
        type: "paragraph",
        content: [{ type: "text", text: Array.from({ length: words }, () => text).join(" ") }],
      },
    ],
  };
}

export type AdminBlogFixture = {
  ids: Map<string, string>;
  draftId: string;
};

/**
 * Replaces every post with the admin-drawn set (UTC site zone, so the drawn dates read as drawn) and, with
 * `extraPublished`, that many older published posts (the footer `98:3310` case: 22 posts leave "+ 2 older posts").
 */
export async function resetAdminBlog(
  db: Db,
  options: { extraPublished?: number; empty?: boolean } = {},
): Promise<AdminBlogFixture> {
  await db.delete(blogPostSlugRedirect);
  await db.delete(blogPost);
  await db.update(siteSettings).set({ timeZone: "UTC" }).where(eq(siteSettings.id, 1));
  const ids = new Map<string, string>();
  if (options.empty) return { ids, draftId: "" };
  for (const sample of SAMPLE_BLOG_POSTS.slice(0, 5)) {
    const value = snapshot(sample);
    const [row] = await db
      .insert(blogPost)
      .values({
        ...columns(value),
        ...stats(value.body),
        status: "published",
        publishedAt: new Date(sample.publishedAt),
        firstPublishedAt: new Date(sample.publishedAt),
        updatedAt: new Date(sample.publishedAt),
      })
      .returning({ id: blogPost.id });
    ids.set(value.title, row!.id);
  }
  for (let n = 1; n <= (options.extraPublished ?? 0); n += 1) {
    const at = new Date(Date.UTC(2025, 0, n, 12));
    const [row] = await db
      .insert(blogPost)
      .values({
        slug: `older-post-${n}`,
        title: `Older post ${n}`,
        excerpt: `An older post number ${n}.`,
        body: bodyOf(300),
        ...stats(bodyOf(300)),
        tags: [],
        coverVariants: [],
        status: "published",
        publishedAt: at,
        firstPublishedAt: at,
        updatedAt: at,
      })
      .returning({ id: blogPost.id });
    ids.set(`Older post ${n}`, row!.id);
  }
  const draft = {
    ...snapshot(SAMPLE_BLOG_DRAFT),
    metaTitle: DRAFT_META_TITLE,
    metaDescription: DRAFT_META_DESCRIPTION,
  };
  const [row] = await db
    .insert(blogPost)
    .values({
      slug: draft.slug,
      status: "draft",
      body: { type: "doc", content: [{ type: "paragraph" }] },
      draft: { ...draft, wordCount: stats(draft.body).wordCount },
      draftUpdatedAt: new Date(Date.now() - 3 * 60 * 60 * 1000),
    })
    .returning({ id: blogPost.id });
  ids.set(DRAFT_TITLE, row!.id);
  return { ids, draftId: row!.id };
}
