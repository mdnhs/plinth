const bar = "block shrink-0 rounded-md bg-muted skeleton-shimmer forced-colors:bg-[GrayText]";

/**
 * `/blog` loading rows (BLG-067, undrawn: the nearest look is the `BlogPostRow` box, OD-200): six rows of the row's
 * spacing (padding 20/0, gap 6, bottom `border`) with a meta bar (160x12), a title bar (60% x 20) and an excerpt bar
 * (85% x 14). A soft pulse, none with reduced motion; no spinner; hidden from assistive tech (the page announces its
 * busy state).
 */
export function BlogListSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <ul aria-hidden="true" data-slot="blog-skeleton" className="flex w-full flex-col">
      {Array.from({ length: rows }, (_, i) => (
        <li
          key={i}
          data-slot="blog-skeleton-row"
          className="flex w-full flex-col gap-space-1-5 border-b border-border py-space-5 motion-safe:animate-pulse"
        >
          <span data-slot="blog-skeleton-meta" className={`${bar} h-3 w-[160px]`} />
          <span data-slot="blog-skeleton-title" className={`${bar} h-5 w-3/5`} />
          <span data-slot="blog-skeleton-excerpt" className={`${bar} h-3.5 w-[85%]`} />
        </li>
      ))}
    </ul>
  );
}
