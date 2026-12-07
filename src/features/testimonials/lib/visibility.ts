/**
 * The one public visibility rule for testimonials (TST-008): only `visible` rows, in `position` order. The cached
 * read, the public API, the home section, the section summary, the nav count, the Content row line and the overview
 * stats and checklist all go through this function, so a hidden testimonial reaches none of them. Pure: the input is
 * not changed.
 */
export function visibleTestimonials<T extends { visible: boolean; position: number }>(
  list: readonly T[],
): T[] {
  return list.filter((item) => item.visible).sort((a, b) => a.position - b.position);
}
