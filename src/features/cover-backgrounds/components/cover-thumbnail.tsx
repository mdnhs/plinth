import Image from "next/image";
import { coverThumbnailSrc } from "../thumbnails";

/**
 * Static preview art of one cover background: the `Cover BG / <Name>` component from Figma
 * (section `133:312`, 320×180), exported to `public/cover-backgrounds/<slug>.webp`.
 * Used by the picker tiles, the Identity card preview and as the poster of the live cover.
 */
export function CoverThumbnail({
  slug,
  className,
  loading = "lazy",
}: {
  slug: string;
  className?: string;
  loading?: "lazy" | "eager";
}) {
  return (
    <Image
      data-slot="cover-thumbnail"
      data-testid={`cover-thumbnail-${slug}`}
      data-cover-slug={slug}
      src={coverThumbnailSrc(slug)}
      alt=""
      aria-hidden="true"
      width={320}
      height={180}
      loading={loading}
      decoding="async"
      unoptimized
      draggable={false}
      className={["pointer-events-none size-full object-cover", className]
        .filter(Boolean)
        .join(" ")}
    />
  );
}
