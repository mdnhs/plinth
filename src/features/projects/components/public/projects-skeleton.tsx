const bar = "shrink-0 bg-muted skeleton-shimmer forced-colors:bg-[GrayText]";

/**
 * Loading state of the project grid (PRJ-071): Figma `Projects / Loading` `2062:13855`. Four skeleton cards in the
 * 2-column grid (1 column below 768, gap 14): the card box (`card`, 1px `border`, radius xl, padding 8/8/16, gap
 * 14), the 248px `muted` media (radius lg), the body (px 10, gap 10): a title bar (160x20, radius md) with the round
 * 36px arrow, two text bars (340x12, 260x12) and four tag pills (56, 72, 64, 32 x 24). A soft pulse, none with
 * reduced motion; no spinner; hidden from assistive tech (the page announces its busy state).
 */
export function ProjectsGridSkeleton({ cards = 4 }: { cards?: number }) {
  return (
    <ul
      aria-hidden="true"
      data-slot="projects-skeleton"
      className="grid w-full grid-cols-1 gap-space-3-5 md:grid-cols-2"
    >
      {Array.from({ length: cards }, (_, i) => (
        <li
          key={i}
          data-slot="projects-skeleton-card"
          className="flex flex-col gap-space-3-5 overflow-hidden rounded-xl border border-border bg-card px-space-2 pt-space-2 pb-space-4 motion-safe:animate-pulse"
        >
          <span
            data-slot="projects-skeleton-media"
            className={`${bar} h-[248px] w-full rounded-lg`}
          />
          <span className="flex w-full flex-col gap-space-2-5 overflow-hidden px-space-2-5">
            <span className="flex w-full items-center justify-between">
              <span
                data-slot="projects-skeleton-bar"
                className={`${bar} h-5 w-[160px] rounded-md`}
              />
              <span data-slot="projects-skeleton-arrow" className={`${bar} size-9 rounded-full`} />
            </span>
            <span
              data-slot="projects-skeleton-bar"
              className={`${bar} h-3 w-[340px] max-w-full rounded-md`}
            />
            <span
              data-slot="projects-skeleton-bar"
              className={`${bar} h-3 w-[260px] max-w-full rounded-md`}
            />
            <span className="flex gap-space-1-5">
              {[56, 72, 64, 32].map((w) => (
                <span
                  key={w}
                  data-slot="projects-skeleton-tag"
                  className={`${bar} h-6 rounded-full`}
                  style={{ width: w }}
                />
              ))}
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}
