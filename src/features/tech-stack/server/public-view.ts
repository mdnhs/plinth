import type { PublicTechStack } from "../schemas/tech-stack";

/**
 * The `GET /api/tech-stack` payload (TEC-021): an explicit allow-list copy of the visible stack, so no field a read
 * may carry (an id, a version, `updatedAt`, an upload key) can reach the answer. Group and item order are kept.
 */
export function techStackPayload(stack: PublicTechStack): PublicTechStack {
  return {
    groups: stack.groups.map((group) => ({
      name: group.name,
      items: group.items.map((item) => ({
        name: item.name,
        monogram: item.monogram,
        logo: item.logo ? { url: item.logo.url, url2x: item.logo.url2x } : null,
      })),
    })),
    display: {
      autoScroll: stack.display.autoScroll,
      showNames: stack.display.showNames,
      grayscaleUntilHover: stack.display.grayscaleUntilHover,
      scrollSpeed: stack.display.scrollSpeed,
    },
  };
}
