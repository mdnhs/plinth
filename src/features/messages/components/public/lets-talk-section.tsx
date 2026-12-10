import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { SectionHeader } from "@/shared/ui/section-header";
import type { LetsTalkContent as Content } from "../../schemas/contact-settings";
import { LetsTalkContent } from "./lets-talk-content";

export type LetsTalkSectionProps = {
  content: Content;
  /** The layout's title or the section label (OD-104). */
  title: string;
  /** The layout's intro; no subtitle when empty. */
  intro?: string;
};

/**
 * The home Let's Talk section (MSG-070, MSG-071): Figma 1920 `Row / Divider 7` `55:361` + header row `54:3753`
 * (Section Header `55:335`, no action) + content row `54:3755` (`36:232`: padding 0/32/48, 0/20/48 at 390); 1440
 * `2019:2553`/`2019:2554`/`2019:2557`, 768 `65:4137`/`65:4138`/`65:4141`, 390 `65:2241`/`65:2242`/`65:2245`. The last
 * section, `id="contact"`.
 */
export function LetsTalkSection({ content, title, intro }: LetsTalkSectionProps) {
  return (
    <section id="contact" aria-labelledby="contact-title" className="scroll-mt-14">
      <HatchRow slot="contact-divider" />
      <PageRow slot="contact-header" bordered>
        <SectionHeader title={title} titleId="contact-title" subtitle={intro || undefined} />
      </PageRow>
      <PageRow slot="contact-content" className="px-space-5 pb-space-12 md:px-space-8">
        <LetsTalkContent content={content} source="section" anchorId="contact" />
      </PageRow>
    </section>
  );
}
