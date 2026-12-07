import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { SectionHeader } from "@/shared/ui/section-header";
import type { PublicTechStack } from "../../schemas/tech-stack";
import { TechGroup } from "./tech-group";

export type TechStackSectionProps = {
  /** The visible stack (TEC-008) as `GET /api/tech-stack` gives it, with the display settings. */
  stack: PublicTechStack;
  /** Section title: the layout's title override or the section label (OD-104). */
  title: string;
  /** The layout's intro override; no subtitle when empty (OD-104). */
  intro?: string;
};

/**
 * The home page Tech Stack section (TEC-060, TEC-061): Figma 1440 `Row / Divider 4` + `Row / Tech Stack header` +
 * `Row / Tech Stack content` (`2019:2416`/`2019:2417`/`2019:2420`); 1920 `55:352`/`54:3732`/`54:3734`, 768
 * `65:4020`/`65:4021`/`65:4024`, 390 `65:2124`/`65:2125`/`65:2128`. Header: the Section Header without a link (none
 * drawn, OD-184). Content: padding 0/32/48 (0/20/48 at 390), the groups 32 below the header. A server component with
 * no client island (the auto-scroll is CSS only, TEC-064).
 */
export function TechStackSection({ stack, title, intro }: TechStackSectionProps) {
  return (
    <section id="stack" aria-labelledby="stack-title" className="scroll-mt-14">
      <HatchRow slot="stack-divider" />
      <PageRow slot="stack-header" bordered>
        <SectionHeader title={title} titleId="stack-title" subtitle={intro || undefined} />
      </PageRow>
      <PageRow slot="stack-content" className="px-space-5 pb-space-12 md:px-space-8">
        <div
          data-slot="tech-stack-groups"
          className="flex flex-col gap-space-5 pt-space-8 md:gap-space-4"
        >
          {stack.groups.map((group, index) => (
            <TechGroup
              key={`${index}-${group.name}`}
              group={group}
              display={stack.display}
              headingId={`stack-group-${index}`}
            />
          ))}
        </div>
      </PageRow>
    </section>
  );
}
