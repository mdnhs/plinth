type Positioned = { position: number };
type VisibleItem = Positioned & { visible: boolean };

/**
 * The one public visibility rule for the tech stack (TEC-008): only `visible` technologies, in group then item
 * `position` order, and only groups that keep at least one. The cached read, the public API, the home section, the
 * navbar link, the section summary, the nav count, the mobile Content row, the missing-logo counts and the overview
 * all go through this function, so a hidden technology (or a group whose technologies are all hidden) reaches none
 * of them. Pure: the input is not changed.
 */
export function visibleTechStack<G extends Positioned & { technologies: readonly VisibleItem[] }>(
  groups: readonly G[],
): (Omit<G, "technologies"> & { technologies: G["technologies"][number][] })[] {
  return [...groups]
    .sort((a, b) => a.position - b.position)
    .map((group) => ({
      ...group,
      technologies: group.technologies
        .filter((tech) => tech.visible)
        .sort((a, b) => a.position - b.position),
    }))
    .filter((group) => group.technologies.length > 0);
}
