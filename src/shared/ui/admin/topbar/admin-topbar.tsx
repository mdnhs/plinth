// client: hosts the controlled global search field and jump-to palette
"use client";

import type { KeyboardEventHandler, ReactNode, Ref } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { SearchField } from "@/shared/ui/search-field";

export type AdminTopbarProps = {
  section: string;
  page: string;
  siteUrl: string;
  searchValue: string;
  onSearchChange: (value: string) => void;
  onSearchFocus?: () => void;
  onSearchBlur?: () => void;
  onSearchKeyDown?: KeyboardEventHandler<HTMLInputElement>;
  searchRef?: Ref<HTMLInputElement>;
  showShortcut?: boolean;
  searchPalette?: ReactNode;
  /** Before the breadcrumb: the shell's sidebar hamburger (ADM-018, OD-123; owner addition, not in Figma). */
  leading?: ReactNode;
  className?: string;
};

/*
 * Figma Admin / Topbar 89:1060 (1184x64): white `background`, 1px bottom `border`, px 32, gap 12.
 * Breadcrumb (Body/Small muted-foreground + "/" in input + Label/Small foreground), 300px SearchField
 * ("Search or jump to…"; the instance has showShortcut off, so no ⌘K chip by default, OD-49), and the Outline
 * "View site" button opening the site in a new tab. `leading` (the owner-added hamburger, OD-123) sits before
 * the breadcrumb with the same 12px gap; without it the bar is exactly the Figma node.
 */
export function AdminTopbar({
  section,
  page,
  siteUrl,
  searchValue,
  onSearchChange,
  onSearchFocus,
  onSearchBlur,
  onSearchKeyDown,
  searchRef,
  showShortcut = false,
  searchPalette,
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

      <div data-slot="admin-topbar-search" className="relative w-[300px] shrink-0">
        <SearchField
          ref={searchRef}
          value={searchValue}
          onChange={onSearchChange}
          onFocus={onSearchFocus}
          onBlur={onSearchBlur}
          onKeyDown={onSearchKeyDown}
          placeholder="Search or jump to…"
          label="Search or jump to admin pages"
          shortcut={showShortcut ? "⌘K" : undefined}
        />
        {searchPalette}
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
