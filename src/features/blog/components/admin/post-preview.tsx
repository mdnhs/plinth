import { mediaUrl } from "@/shared/lib/rich-text/media";
import { Icon } from "@/shared/ui/icon/icon";
import { HatchRow } from "@/shared/ui/page-row";
import { publicMeta, readingMinutes } from "../../lib/format";
import type { BlogRowData } from "../../lib/row";
import type { AdminPost } from "../../schemas/post";
import { MorePosts } from "../public/more-posts";
import { PostBody } from "../public/post-body";
import { PostHeader, type PostAuthor } from "../public/post-header";
import { ShareRow } from "../public/share-row";

/**
 * The preview of a post's draft (BLG-044, OD-203): the public post page components (`PostHeader`, the hatch,
 * `PostBody` with the article, `ShareRow` and `MorePosts`, both disabled) rendering the draft, under the "Preview · Not
 * published" banner (the `101:4648` banner look). Server component: nothing here runs in the browser except the
 * shared image loader.
 */
export function PostPreview({
  post,
  zone,
  author,
  more,
  url,
}: {
  post: AdminPost;
  zone: string;
  author: PostAuthor;
  /** The More posts rows the published post would show (rendered disabled). */
  more: BlogRowData[];
  /** The canonical post URL the share row would use. */
  url: string;
}) {
  const draft = post.editing;
  const date = post.publishedAt ?? draft.publishDate ?? new Date();
  const meta = publicMeta(
    { publishedAt: date, readingMinutes: readingMinutes(post.wordCount) },
    zone,
    draft.tags[0] ?? null,
  );
  const large = draft.coverVariants.find((v) => v.width === 1600) ?? draft.coverVariants.at(-1);
  const coverUrl = large ? mediaUrl(post.storagePublicBaseUrl, large.key) : null;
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
      <div data-slot="blog-preview-page">
        <article aria-labelledby="post-title">
          <PostHeader
            back="text"
            author={author}
            post={{
              title: draft.title || "Untitled post",
              excerpt: draft.excerpt,
              meta,
              cover:
                coverUrl && large
                  ? { src: coverUrl, width: large.width, height: large.height }
                  : null,
              coverAlt: draft.coverAlt,
            }}
          />
          <HatchRow slot="post-divider" />
          <PostBody body={draft.body} mediaBaseUrl={post.storagePublicBaseUrl}>
            <ShareRow url={url} disabled />
          </PostBody>
        </article>
        {more.length > 0 ? <MorePosts posts={more} disabled /> : null}
      </div>
    </div>
  );
}
