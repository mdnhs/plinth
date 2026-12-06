/**
 * The one public visibility rule for education entries (EDU-008): only `visible` entries, in `position` order. The
 * cached read, the public API, the home section, the navbar link, JSON-LD, the section summary, the nav count and the
 * overview all go through this function, so a hidden entry reaches none of them.
 */
export function visibleEducation<T extends { visible: boolean; position: number }>(
  list: readonly T[],
): T[] {
  return list.filter((entry) => entry.visible).sort((a, b) => a.position - b.position);
}
