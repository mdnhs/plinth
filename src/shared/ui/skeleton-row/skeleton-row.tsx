/*
 * Figma Skeleton Row 87:921 (760x64): padding 14/16, gap 16, items centred, no fill; five `muted` shapes
 * with radius sm: Thumb 48x36, a Lines column (gap 8) of a 220x12 and a 140x10 bar, Badge 72x20, Meta 64x12.
 * The Figma frame is static and its description asks for no shimmer, so nothing animates. Decorative:
 * hidden from assistive tech (the list that shows it announces its own busy state). In forced colors the
 * muted fills would disappear, so the shapes are painted GrayText there.
 */
const shape =
  "shrink-0 rounded-sm bg-muted skeleton-shimmer forced-colors:forced-color-adjust-none forced-colors:bg-[GrayText]";

export function SkeletonRow() {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton-row"
      className="flex w-full items-center gap-space-4 px-space-4 py-space-3-5"
    >
      <div data-shape="thumb" className={`${shape} h-9 w-12`} />
      <div data-slot="skeleton-lines" className="flex min-w-px flex-1 flex-col gap-space-2">
        <div data-shape="line-1" className={`${shape} h-3 w-[220px]`} />
        <div data-shape="line-2" className={`${shape} h-2.5 w-[140px]`} />
      </div>
      <div data-shape="badge" className={`${shape} h-5 w-[72px]`} />
      <div data-shape="meta" className={`${shape} h-3 w-16`} />
    </div>
  );
}
