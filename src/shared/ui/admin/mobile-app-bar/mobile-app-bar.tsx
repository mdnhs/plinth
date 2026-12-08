// client: forwards search, account and back interactions
"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import type { ImageSource } from "@/shared/lib/image-source";
import { Avatar } from "@/shared/ui/avatar";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

/** The Detail bar's one action (Figma "Trailing"): a link, an external link (new tab) or a disabled button. */
export type MobileTrailingAction = {
  /** An id for the button (a page returns the focus to it, MSG-096). */
  id?: string;
  label: string;
  icon: IconName;
  href?: string;
  /** Opens `href` in a new tab (View on site). */
  external?: boolean;
  disabled?: boolean;
  /**
   * Runs on press before the link navigates; `preventDefault()` keeps the page (EDU-050 opens its sheet in place).
   * Without `href` the action is a button that runs it (BLG-052 Preview, BLG-050 search).
   */
  onClick?: (event: MouseEvent<HTMLElement>) => void;
  /** A button that opens something in the page (the search row): its `aria-expanded`. */
  expanded?: boolean;
  /** The id of what it opened (`aria-controls`), given only while that is in the page. */
  controls?: string;
};

export type MobileAppBarProps =
  | {
      type: "root";
      title: string;
      owner: { name: string; avatar?: ImageSource };
      onSearch?: () => void;
      onAccount?: () => void;
      className?: string;
    }
  | {
      type: "detail";
      title: string;
      backHref?: string;
      backLabel?: string;
      onBack?: (event?: MouseEvent<HTMLAnchorElement>) => void;
      trailingLabel?: string;
      onTrailing?: () => void;
      /** Replaces the overflow button with a page action (EXP-050 "+", EXP-052 eye). */
      trailing?: MobileTrailingAction | null;
      /**
       * A second action left of `trailing` (BLG-050 search, OD-198), 4px further apart than the gap so the 44px hit
       * areas do not overlap; a 44px spacer after Back keeps the title centred.
       */
      secondary?: MobileTrailingAction | null;
      className?: string;
    };

const actionBtnClasses =
  "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-foreground outline-none hover:bg-surface-subtle focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-ring focus-visible:focus-forced";

/** The 40px Figma buttons keep their size; an invisible 2px ring makes the touch target 44x44 (EXP-053). */
const hit44 = "relative after:absolute after:-inset-0.5";

/**
 * Mobile top app bar (`ADM-015..018`, Figma `107:4776`): Root (`Overview`/hubs with search + 32px
 * avatar) and Detail (40x40 back target + centered title + optional overflow button).
 */
export function MobileAppBar(props: MobileAppBarProps) {
  if (props.type === "root") {
    return (
      <div
        data-slot="mobile-app-bar"
        data-variant="root"
        className={[
          "flex w-full items-center gap-space-1 border-b border-border bg-background pt-space-1-5 pb-space-2-5 pr-space-3 pl-space-5",
          props.className,
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <span
          data-slot="mobile-app-bar-title"
          className="min-w-px flex-1 truncate text-heading-admin-page text-foreground"
        >
          {props.title}
        </span>
        <button
          type="button"
          aria-label="Search or jump to"
          data-slot="mobile-app-bar-search"
          onClick={props.onSearch}
          className={actionBtnClasses}
        >
          <Icon name="search-01" size={22} />
        </button>
        <div className="relative flex size-10 shrink-0 items-center justify-center">
          <span aria-hidden="true" className="pointer-events-none flex">
            <Avatar name={props.owner.name} src={props.owner.avatar} size={32} />
          </span>
          <button
            type="button"
            aria-label="Account menu"
            data-slot="mobile-app-bar-account"
            onClick={props.onAccount}
            className={`${actionBtnClasses} absolute inset-0 hover:bg-foreground/5`}
          />
        </div>
      </div>
    );
  }

  return (
    <div
      data-slot="mobile-app-bar"
      data-variant="detail"
      className={[
        "flex w-full items-center gap-space-1 border-b border-border bg-background pt-space-1-5 pb-space-2-5 px-space-1-5",
        props.className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      {props.backHref ? (
        <Link
          href={props.backHref}
          aria-label={props.backLabel ?? "Back"}
          data-slot="mobile-app-bar-back"
          onClick={(e) => props.onBack?.(e)}
          className={`${actionBtnClasses} ${hit44}`}
        >
          <Icon name="arrow-left-01" size={22} />
        </Link>
      ) : (
        <button
          type="button"
          aria-label={props.backLabel ?? "Back"}
          data-slot="mobile-app-bar-back"
          onClick={() => props.onBack?.()}
          className={`${actionBtnClasses} ${hit44}`}
        >
          <Icon name="arrow-left-01" size={22} />
        </button>
      )}
      {props.secondary ? <span aria-hidden="true" className="h-10 w-11 shrink-0" /> : null}
      <span
        data-slot="mobile-app-bar-title"
        className="min-w-px flex-1 truncate text-center text-heading-h4 leading-[19px] text-foreground"
      >
        {props.title}
      </span>
      {props.secondary ? (
        // 4px more apart than the bar's gap, so the two 44px hit areas never overlap; the spacer after Back is 44.
        <span className="mr-space-1 flex shrink-0">
          <TrailingAction action={props.secondary} slot="mobile-app-bar-secondary" />
        </span>
      ) : null}
      {props.trailing ? (
        <TrailingAction action={props.trailing} />
      ) : props.onTrailing ? (
        <button
          type="button"
          aria-label={props.trailingLabel ?? "More actions"}
          data-slot="mobile-app-bar-trailing"
          onClick={props.onTrailing}
          className={`${actionBtnClasses} ${hit44}`}
        >
          <Icon name="more-horizontal" size={22} />
        </button>
      ) : (
        <span aria-hidden="true" className="size-10 shrink-0" />
      )}
    </div>
  );
}

function TrailingAction({
  action,
  slot = "mobile-app-bar-trailing",
}: {
  action: MobileTrailingAction;
  slot?: string;
}) {
  const className = `${actionBtnClasses} ${hit44} disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent`;
  const icon = <Icon name={action.icon} size={22} />;
  if (action.href && !action.disabled) {
    return action.external ? (
      <a
        href={action.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={action.label}
        data-slot={slot}
        className={className}
      >
        {icon}
      </a>
    ) : (
      <Link
        href={action.href}
        aria-label={action.label}
        data-slot={slot}
        onClick={action.onClick}
        className={className}
      >
        {icon}
      </Link>
    );
  }
  return (
    <button
      type="button"
      id={action.id}
      aria-label={action.label}
      aria-expanded={action.expanded}
      aria-controls={action.controls}
      disabled={action.disabled}
      data-slot={slot}
      onClick={action.onClick}
      className={className}
    >
      {icon}
    </button>
  );
}
