import { describe, expect, it } from "vitest";
import { visibleTechStack } from "../lib/visibility";

describe("tech stack visibility", () => {
  it("[TEC-008] only visible technologies in group then item position order, and only groups that keep one", () => {
    const groups = [
      {
        name: "Tools",
        position: 2,
        technologies: [
          { name: "GitHub", visible: true, position: 1 },
          { name: "Figma", visible: true, position: 0 },
        ],
      },
      {
        name: "All hidden",
        position: 0,
        technologies: [{ name: "Secret", visible: false, position: 0 }],
      },
      { name: "Empty", position: 3, technologies: [] },
      {
        name: "Frontend",
        position: 1,
        technologies: [
          { name: "React", visible: true, position: 2 },
          { name: "Hidden", visible: false, position: 0 },
          { name: "Next.js", visible: true, position: 1 },
        ],
      },
    ];
    const visible = visibleTechStack(groups);
    expect(visible.map((g) => [g.name, g.technologies.map((t) => t.name)])).toEqual([
      ["Frontend", ["Next.js", "React"]],
      ["Tools", ["Figma", "GitHub"]],
    ]);
    // Pure: the input is not reordered or filtered in place.
    expect(groups[0]!.technologies.map((t) => t.name)).toEqual(["GitHub", "Figma"]);
    expect(groups).toHaveLength(4);
  });
});
