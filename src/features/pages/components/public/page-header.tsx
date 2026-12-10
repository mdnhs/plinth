import Link from "next/link";
import { RevealWords } from "@/shared/ui/reveal-words";
import { HatchRow, PageRow } from "@/shared/ui/page-row";

/**
 * The page header of About, Privacy and Terms (PGS-080, PGS-090): Figma `Row / Page header` (About `2022:1757`, Privacy
 * `2022:2072`, Terms `2022:2154`; 1440 `2022:3069`, 768 `2022:4375`, 390 `2022:5633`): the 896 column, padding 40 top /
 * 32 bottom / 32 sides (20 at 390), a column with gap 18:
 * - "← Home" (Mono/Small `muted-foreground`, the arrow decorative so the link is named "Home"), to `/`;
 * - on the legal pages "Last updated · <date>" (Mono/Small `muted-foreground`, `lastUpdatedLabel`);
 * - the title, the page's one `h1` (Heading/H1 40, Heading/H2 30 at 390);
 * - the intro (Body/Large 17/28 `foreground-secondary`), left out when empty.
 * Mono/Small sets a fractional `normal` line in Chrome; Figma's text box is 16, so the line height is pinned.
 * The hatch divider that follows is rendered by the caller (only when a body row follows).
 */
export function PageHeader({
  title,
  intro,
  lastUpdated,
}: {
  title: string;
  intro: string;
  lastUpdated?: string | null;
}) {
  return (
    <PageRow
      slot="page-header"
      className="flex flex-col items-start gap-[18px] px-space-5 pt-space-10 pb-space-8 md:px-space-8"
    >
      <Link
        href="/"
        data-slot="page-home-link"
        className="rounded-xs text-mono-small leading-4 whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:-m-px focus-visible:text-foreground focus-visible:ring-focus"
      >
        <span aria-hidden="true">← </span>Home
      </Link>
      {lastUpdated ? (
        <p
          data-slot="page-last-updated"
          className="text-mono-small leading-4 text-muted-foreground"
        >
          {lastUpdated}
        </p>
      ) : null}
      <h1
        data-slot="page-title"
        className="w-full text-heading-h2 text-foreground [overflow-wrap:anywhere] md:text-heading-h1"
      >
        <RevealWords delay={0.1}>{title}</RevealWords>
      </h1>
      {intro ? (
        <p
          data-slot="page-intro"
          className="w-full text-body-large text-foreground-secondary [overflow-wrap:anywhere]"
        >
          {intro}
        </p>
      ) : null}
    </PageRow>
  );
}

/** The hatch divider between the page header and the page body (`2022:1767`). */
export function PageHeaderDivider() {
  return <HatchRow slot="page-header-divider" />;
}
