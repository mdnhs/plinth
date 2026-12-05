import type { ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";

export type AdminTopbarProps = {
  section: string;
  page: string;
  siteUrl: string;
  /**
   * The global search in the 300px search slot: the shell passes the Search Card (ADM-025, OD-124), whose open
   * card overlays the page as a popover, so the bar stays 64 high.
   */
  search?: ReactNode;
  /** Before the breadcrumb: the shell's sidebar hamburger (ADM-018, OD-123; owner addition, not in Figma). */
  leading?: ReactNode;
  className?: string;
};

/*
 * Figma Admin / Topbar 89:1060 (1184x64): white `background`, 1px bottom `border`, px 32, gap 12.
 * Breadcrumb (Body/Small muted-foreground + "/" in input + Label/Small foreground), the 300px search slot, and the
 * Outline "View site" button opening the site in a new tab. The Figma search field (300x36 "Search or jump to…")
 * is replaced by the owner-chosen Pin UI Search Card (OD-124, settles OD-49), passed in as `search`. `leading` (the
 * owner-added hamburger, OD-123) sits before the breadcrumb with the same 12px gap.
 */
export function AdminTopbar({
  section,
  page,
  siteUrl,
  search,
  leading,
  className,
}: AdminTopbarProps) {
  return (
    <header
      data-slot="admin-topbar"
      className={[
        "flex h-16 w-full shrink-0 items-center gap-space-3 border-b border-border bg-background px-space-8",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {leading}
      <div
        data-slot="admin-topbar-breadcrumb"
        className="flex min-w-px flex-1 items-center gap-space-2 whitespace-nowrap"
      >
        <span className="text-body-small text-muted-foreground">{section}</span>
        <span aria-hidden="true" className="text-body-small text-input">
          /
        </span>
        <span className="text-label-small leading-[18px] text-foreground">{page}</span>
      </div>

      {/* pt-px: a 50px search sits 7px from the top and from the bottom edge (1px border included), on whole pixels */}
      <div
        data-slot="admin-topbar-search"
        className="relative flex w-[300px] shrink-0 items-center self-stretch pt-px"
      >
        {search}
      </div>

      <Button variant="outline" asChild>
        <a href={siteUrl} target="_blank" rel="noopener noreferrer">
          View site
          <Icon name="arrow-up-right-01" size={16} />
        </a>
      </Button>
    </header>
  );
}
