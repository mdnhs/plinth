import { ProjectCard } from "@/shared/ui/project-card";

// Figma Project Card 32:115 (408x450). The placeholder screenshot is the Figma image downloaded to
// public/design-system (never a Figma URL). Hover is forced by the spec (CSS :hover). The Hover render
// (448x486) shows the card on the Figma canvas grey (`border`, #e4e4e7) at (20, 12) with its shadow bleed.
// Every Figma render paints that grey in the corner squares outside the rounded card, so the default and
// dimmed frames sit on `bg-border` too (otherwise the page's white shows there).
// Figma rounds text boxes up to whole pixels (tag 43, count 34, impact pill 153), so the baseline instances
// pin those min widths for the visual layer (docs/figma-issues.md); the natural widths are asserted too.
// Edge cases 58:306 (long title, many tags) and 58:331 (no screenshot) are in the 408px column.
const image = {
  src: "/design-system/project-screenshot.png",
  width: 1536,
  height: 1024,
  alt: "",
};
const base = {
  title: "Project",
  description: "Description",
  tags: ["Tag", "Tag", "Tag", "Tag"],
  meta: "FRONTEND LEAD · 2025",
  impact: "B2C + B2B platforms",
  image,
};

export function ProjectCardEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <div
        data-figma="project-card-default"
        className="w-[408px] bg-border [&_[data-slot=project-card-tag]]:min-w-[43px] [&_[data-slot=project-card-more]]:min-w-[34px] [&_[data-slot=impact]]:min-w-[153px]"
      >
        <ProjectCard {...base} />
      </div>
      <div
        data-figma="project-card-hover"
        className="h-[486px] w-[448px] bg-border pt-[12px] pl-[20px]"
      >
        <div className="w-[408px] [&_[data-slot=project-card-tag]]:min-w-[43px] [&_[data-slot=project-card-more]]:min-w-[34px] [&_[data-slot=impact]]:min-w-[153px]">
          <ProjectCard {...base} />
        </div>
      </div>
      <div
        data-figma="project-card-dimmed"
        className="w-[408px] bg-border [&_[data-slot=project-card-tag]]:min-w-[43px] [&_[data-slot=project-card-more]]:min-w-[34px] [&_[data-slot=impact]]:min-w-[153px]"
      >
        <ProjectCard {...base} dimmed />
      </div>
      <div data-figma="project-card-linked" className="w-[408px]">
        <ProjectCard {...base} href="/dev/components#project-card" />
      </div>
      <div data-figma="project-card-long" className="w-[408px]">
        <ProjectCard
          title="Tripwell — B2C & B2B flight and hotel booking platform"
          description="Full OTA platforms for flights and hotels with authentication, role-based access control, real-time booking status, and a 15% faster API response."
          tags={["Next.js", "Zustand", "Tailwind CSS", "A", "B", "C", "D", "E", "F", "G"]}
          meta="FRONTEND ENGINEER · 2025"
          impact="B2C + B2B platforms, flights & hotels"
          image={image}
        />
      </div>
      <div data-figma="project-card-no-image" className="w-[408px]">
        <ProjectCard
          title="Internal tool"
          description="A project without an uploaded screenshot falls back to this neutral panel."
          tags={["React", "Node.js", "Postgres"]}
          meta="FRONTEND LEAD · 2025"
          impact="B2C + B2B platforms"
        />
      </div>
    </div>
  );
}
