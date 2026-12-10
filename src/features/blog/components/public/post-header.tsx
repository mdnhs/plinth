import Link from "next/link";
import type { ImageSource } from "@/shared/lib/image-source";
import { GALLERY_PHOTO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { Avatar } from "@/shared/ui/avatar";
import { PageRow } from "@/shared/ui/page-row";
import { R2Image } from "@/shared/ui/r2-image";

/** What the post header shows (BLG-068): the published post on its page, the draft in the admin preview (BLG-044). */
export type PostHeaderData = {
  title: string;
  excerpt: string;
  /** "Nov 12, 2026  ·  6 min read  ·  Design Systems" (`publicMeta` with the first tag). */
  meta: string;
  /** The `-w1600` cover (the R2 loader picks the variant for the `srcset`); null draws no image block. */
  cover: { src: string; width: number; height: number } | null;
  coverAlt: string;
};

/** The profile as the author row shows it (OD-199): the full name and the avatar; null without a published profile. */
export type PostAuthor = { name: string; avatar: ImageSource | null } | null;

/**
 * `Row / Post header` (BLG-068): Figma 1920 `63:838`, 1440 `2019:3164`, 768 `73:1135`, 390 `65:4701`. Padding
 * 40/32/32 (40/20/32 at 390), gap 18: "← All posts" (Mono/Small link to `/blog`), the meta line (Mono/Small), the H1
 * title (Heading/H2 at 390), the lead (Body/Large `foreground-secondary`), the author row (avatar 32 and the full
 * name, Label/Small, gap 10) and the cover box (`muted`, radius xl, 380 high, 320 at 768, 200 at 390, `object-cover`,
 * `priority`: the LCP image). `back` renders the back link as plain text (the admin preview, BLG-044).
 */
export function PostHeader({
  post,
  author,
  back = "link",
}: {
  post: PostHeaderData;
  author: PostAuthor;
  back?: "link" | "text";
}) {
  const backClass =
    "text-mono-small text-muted-foreground outline-none hover:text-foreground focus-visible:rounded-xs focus-visible:ring-focus";
  return (
    <PageRow
      slot="post-header"
      className="flex flex-col items-start gap-[18px] px-space-5 pt-space-10 pb-space-8 md:px-space-8"
    >
      {back === "link" ? (
        <Link href="/blog" data-slot="post-back" className={backClass}>
          ← All posts
        </Link>
      ) : (
        <span data-slot="post-back" className={backClass}>
          ← All posts
        </span>
      )}
      <p
        data-slot="post-meta"
        className="text-mono-small whitespace-pre-wrap text-muted-foreground"
      >
        {post.meta}
      </p>
      <h1
        id="post-title"
        data-slot="post-title"
        className="text-heading-h2 w-full break-words text-foreground md:text-heading-h1"
      >
        {post.title}
      </h1>
      {post.excerpt ? (
        <p data-slot="post-lead" className="text-body-large w-full text-foreground-secondary">
          {post.excerpt}
        </p>
      ) : null}
      {author ? (
        <div data-slot="post-author" className="flex items-center gap-space-2-5">
          <span aria-hidden="true" className="flex">
            <Avatar
              name={author.name}
              size={32}
              {...(author.avatar ? { src: author.avatar } : {})}
            />
          </span>
          <p className="text-label-small text-foreground">{author.name}</p>
        </div>
      ) : null}
      {post.cover ? (
        <div
          data-slot="post-cover"
          className="relative h-[200px] w-full overflow-hidden rounded-xl bg-muted md:h-[320px] lg:h-[380px]"
        >
          <R2Image
            src={post.cover.src}
            widths={GALLERY_PHOTO_WIDTHS}
            width={post.cover.width}
            height={post.cover.height}
            alt={post.coverAlt}
            sizes="(min-width: 896px) 830px, calc(100vw - 40px)"
            priority
            className="size-full object-cover"
          />
        </div>
      ) : null}
    </PageRow>
  );
}
