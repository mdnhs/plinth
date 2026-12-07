import { mediaUrl } from "@/shared/lib/rich-text/media";
import { DividerHatch } from "@/shared/ui/divider-hatch";
import { Icon } from "@/shared/ui/icon/icon";
import { RichTextContent } from "@/shared/ui/rich-text-content";
import { SectionHeader } from "@/shared/ui/section-header";
import { publicMeta, readingMinutes } from "../../lib/format";
import type { AdminPost } from "../../schemas/post";

const DISABLED_BUTTON =
  "inline-flex items-center justify-center gap-space-2 rounded-md border border-input bg-background px-space-4 py-space-2-5 text-label-small text-foreground opacity-50";

/**
 * The preview of a post's draft (BLG-044, OD-203): the post page parts (meta, title, lead, author, cover, hatch, the
 * article, the share row and More posts, both disabled) under the "Preview · Not published" banner (the `101:4648`
 * banner look). Server component: nothing here runs in the browser.
 */
export function PostPreview({
  post,
  zone,
  authorName,
}: {
  post: AdminPost;
  zone: string;
  authorName: string;
}) {
  const draft = post.editing;
  const date = post.publishedAt ?? draft.publishDate ?? new Date();
  const meta = publicMeta(
    { publishedAt: date, readingMinutes: readingMinutes(post.wordCount) },
    zone,
    draft.tags[0] ?? null,
  );
  const medium = draft.coverVariants.find((v) => v.width === 1600) ?? draft.coverVariants.at(-1);
  const coverUrl = mediaUrl(post.storagePublicBaseUrl, medium?.key ?? draft.coverKey ?? "");
  return (
    <div data-slot="blog-preview" className="flex flex-col gap-space-6">
      <div
        role="status"
        data-slot="blog-preview-banner"
        className="flex items-center gap-space-2-5 rounded-md border border-warning-border bg-warning-subtle px-space-3-5 py-space-2-5 text-label-small text-foreground"
      >
        <Icon name="view" size={16} />
        <span>Preview · Not published</span>
      </div>
      <article className="mx-auto flex w-full max-w-[830px] flex-col gap-space-6 bg-background p-space-8">
        <header className="flex flex-col gap-space-4">
          <span className="text-mono-small text-muted-foreground opacity-50">← All posts</span>
          <p data-slot="blog-preview-meta" className="text-mono-small text-muted-foreground">
            {meta}
          </p>
          <h1 className="text-heading-h1 text-foreground">{draft.title || "Untitled post"}</h1>
          {draft.excerpt ? (
            <p className="text-body-large text-foreground-secondary">{draft.excerpt}</p>
          ) : null}
          <p className="text-label-small text-foreground">{authorName}</p>
          {coverUrl ? (
            // eslint-disable-next-line @next/next/no-img-element -- the bucket's own URL, as the post page shows it
            <img
              src={coverUrl}
              alt={draft.coverAlt}
              className="h-[380px] w-full rounded-lg object-cover"
            />
          ) : null}
        </header>
        <DividerHatch />
        <div data-slot="blog-preview-body">
          <RichTextContent
            doc={draft.body}
            variant="article"
            mediaBaseUrl={post.storagePublicBaseUrl}
          />
        </div>
        <div className="flex gap-space-2">
          <button type="button" disabled className={DISABLED_BUTTON}>
            Copy link
          </button>
          <button type="button" disabled className={DISABLED_BUTTON}>
            Share on LinkedIn
          </button>
        </div>
        <div aria-disabled="true" className="opacity-50">
          <SectionHeader title="More posts" />
        </div>
      </article>
    </div>
  );
}
