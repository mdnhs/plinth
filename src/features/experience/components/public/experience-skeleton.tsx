const bar = "max-w-full shrink-0 rounded-md bg-muted skeleton-shimmer forced-colors:bg-[GrayText]";

/**
 * Loading state of the timeline (EXP-070): Figma `Experience / Loading` `56:358`. One skeleton row per expected
 * item: the 40px `muted` logo tile (radius lg) on the rail with the timeline line drawn below it, and a card
 * (`card`, 1px `border`, radius lg, padding 18/20, gap 10) with four `muted` bars (280x18, 200x12, 620x12,
 * 480x12, radius md). Static, no spinner, hidden from assistive tech (the page announces its busy state).
 */
export function ExperienceTimelineSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <ol
      aria-hidden="true"
      data-slot="experience-skeleton"
      className="flex w-full flex-col pt-space-8"
    >
      {Array.from({ length: rows }, (_, i) => (
        <li
          key={i}
          data-slot="experience-skeleton-row"
          className="flex w-full items-start gap-space-4"
        >
          <div className="flex w-10 shrink-0 flex-col items-center self-stretch">
            <span
              data-slot="experience-skeleton-logo"
              className="size-10 shrink-0 rounded-lg bg-muted skeleton-shimmer"
            />
            {i < rows - 1 ? (
              <span
                data-slot="experience-skeleton-line"
                className="min-h-px w-0.5 flex-1 bg-border/75"
              />
            ) : null}
          </div>
          <div className={`min-w-0 flex-1 ${i < rows - 1 ? "pb-space-7" : ""}`}>
            <div
              data-slot="experience-skeleton-card"
              className="flex w-full flex-col items-start gap-space-2-5 overflow-hidden rounded-lg border border-border bg-card px-space-5 py-[18px]"
            >
              <span className={`${bar} h-[18px] w-[280px]`} />
              <span className={`${bar} h-3 w-[200px]`} />
              <span className={`${bar} h-3 w-[620px]`} />
              <span className={`${bar} h-3 w-[480px]`} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}
