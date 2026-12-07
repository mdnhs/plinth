// The home-drawn tech stack of `2019:2424` (OD-176, OD-177): 3 groups, 18 technologies, the drawn monograms ("A" for
// Next.js as drawn, "Rx", "Z", "Nd", "Pg", "GQ", "{ }", "WS") and logos for the drawn logo pills, exported from the
// same frame (`./logos/*.svg`; GitHub is the home pill's `github-home.svg`, not the admin glyph). Test fixture only
// (never seeded or shipped); the display settings are the drawn static page (Auto-scroll off, names on, no grayscale).
import type { FixtureGroup } from "./admin";

export const PUBLIC_STACK: FixtureGroup[] = [
  {
    name: "Frontend",
    technologies: [
      { name: "Next.js", logo: null, monogram: "A" },
      { name: "React", logo: "react" },
      { name: "TypeScript", logo: "typescript" },
      { name: "Tailwind CSS", logo: "tailwind-css" },
      { name: "shadcn/ui", logo: "shadcn-ui" },
      { name: "Redux", logo: null, monogram: "Rx" },
      { name: "Zustand", logo: null, monogram: "Z" },
    ],
  },
  {
    name: "Backend & data",
    technologies: [
      { name: "Node.js", logo: null, monogram: "Nd" },
      { name: "PostgreSQL", logo: null, monogram: "Pg" },
      { name: "GraphQL", logo: null, monogram: "GQ" },
      { name: "REST APIs", logo: null, monogram: "{ }" },
      { name: "WebSockets", logo: null, monogram: "WS" },
    ],
  },
  {
    name: "Tools & AI",
    technologies: [
      { name: "Figma", logo: "figma" },
      { name: "GitHub", logo: "github-home" },
      { name: "VS Code", logo: "vs-code" },
      { name: "Claude", logo: "claude" },
      { name: "OpenAI", logo: "openai" },
      { name: "MCP", logo: "mcp" },
    ],
  },
];

/** The drawn home page: static wrapped groups with names, no grayscale (TEC-061, TEC-064). */
export const PUBLIC_DISPLAY = {
  autoScroll: false,
  showNames: true,
  grayscaleUntilHover: false,
  scrollSpeed: "slow" as const,
};
