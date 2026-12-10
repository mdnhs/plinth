import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { SectionHeader } from "@/shared/ui/section-header";
import type { GithubHomeView } from "../../server/home";
import { ContributionCard } from "./contribution-card";
import { GithubError } from "./github-error";
import { GithubLoading } from "./github-loading";

export type GithubSectionProps = {
  /** The public view for a saved username (GHB-003); the page renders nothing for `absent`. */
  view: Exclude<GithubHomeView, { state: "absent" }>;
  /** Section title: the layout's title override or the section label (OD-104). */
  title: string;
  /** The layout's intro override; no subtitle when empty (OD-104). */
  intro?: string;
};

/**
 * The home GitHub section (GHB-060..GHB-068): Figma 1920 `Row / Divider 3` `55:349`, header row `54:3725` (Section
 * Header `55:303` with the suffix "· @<username>") and content row `54:3727` (`34:232`: padding 0/32/48, content
 * `34:236` with 32 top padding); 1440 the same 896 column; 768 `65:3619`/`65:3620`/`65:3623`; 390 `65:1724`/`65:1727`
 * (padding 0/20/48). The content is the ready card, the loading frame `56:374` (pending) or the error frame `56:752`.
 * A server component; the error card's Retry is the only client island.
 */
export function GithubSection({ view, title, intro }: GithubSectionProps) {
  return (
    <section id="github" aria-labelledby="github-title" className="scroll-mt-14">
      <HatchRow slot="github-divider" />
      <PageRow slot="github-header" bordered>
        <SectionHeader
          title={title}
          titleId="github-title"
          suffix={`· @${view.username}`}
          subtitle={intro || undefined}
        />
      </PageRow>
      <PageRow slot="github-content">
        {/* `34:232` / `65:3625` / `65:1729`: the drawn "GitHub section" frame inside the column's side borders. */}
        <div data-slot="github-section" className="px-space-5 pb-space-12 md:px-space-8">
          <div data-slot="github-body" className="overflow-hidden pt-space-8">
            {view.state === "ready" ? (
              <ContributionCard calendar={view.calendar} />
            ) : view.state === "pending" ? (
              <GithubLoading />
            ) : (
              <GithubError profileUrl={view.profileUrl} />
            )}
          </div>
        </div>
      </PageRow>
    </section>
  );
}
