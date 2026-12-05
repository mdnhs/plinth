import Link from "next/link";
import type { MouseEventHandler, ReactElement } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

export type AdminNavItemProps = {
  label: string;
  icon: IconName;
  href?: string;
  active?: boolean;
  count?: number | string;
  unread?: number | string;
  disabled?: boolean;
  onClick?: MouseEventHandler<HTMLAnchorElement | HTMLButtonElement>;
  /**
   * Icon-only rail item for the collapsed desktop sidebar (ADM-018, OD-123, owner addition; Figma has no
   * collapsed state): 40x36, icon centred, label and count kept for screen readers only, an unread dot,
   * and a Tooltip on the right naming the item. Needs a TooltipProvider above it (the admin root has one).
   */
  collapsed?: boolean;
  className?: string;
};

/*
 * Figma Admin / Nav Item 85:679 (Default 85:649 224x36, Hover 85:659 224x36, Active 85:669 224x35).
 * Padding 8/8/8/10, gap 10, radius md. Default: Label/Nav 20px line in muted-foreground; Hover:
 * surface-subtle fill, foreground text; Active: brand-subtle fill, Label/Strong (pinned 19px line -> 35px
 * height), foreground text, 3x18 accent-600 bar at the left. Focus uses box-shadow + 1px outline so
 * the active bar and neighbours never shift. Plain class strings, not cn (tailwind-merge drops text-label-*
 * beside text-foreground).
 */
export function AdminNavItem({
  label,
  icon,
  href,
  active = false,
  count,
  unread,
  disabled = false,
  onClick,
  collapsed = false,
  className,
}: AdminNavItemProps) {
  const classes = [
    collapsed
      ? "relative flex h-9 w-10 items-center justify-center rounded-md outline-none select-none"
      : "relative flex w-full items-center gap-space-2-5 rounded-md py-space-2 pr-space-2 pl-space-2-5 outline-none select-none",
    "focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-ring focus-visible:focus-forced",
    disabled
      ? "cursor-not-allowed text-label-nav text-muted-foreground opacity-50"
      : active
        ? "bg-brand-subtle text-label-strong leading-[19px] text-foreground"
        : "cursor-pointer text-label-nav text-muted-foreground hover:bg-surface-subtle hover:text-foreground focus-visible:text-foreground",
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      {active && !disabled ? (
        <span
          data-slot="nav-active-bar"
          aria-hidden="true"
          className="absolute top-1/2 left-0 h-[18px] w-[3px] -translate-y-1/2 rounded-[2px] bg-accent-600"
        />
      ) : null}
      <Icon
        name={icon}
        size={18}
        className={!active || disabled ? "text-muted-foreground" : undefined}
      />
      <span
        data-slot="nav-label"
        className={collapsed ? "sr-only" : "min-w-px flex-1 truncate text-left"}
      >
        {label}
      </span>
      {collapsed ? (
        unread !== undefined ? (
          <>
            <span data-slot="nav-unread" className="sr-only">
              , {unread} unread
            </span>
            <span
              data-slot="nav-unread-dot"
              aria-hidden="true"
              className="absolute top-[6px] right-[6px] size-2 rounded-full bg-success-strong"
            />
          </>
        ) : count !== undefined ? (
          <span data-slot="nav-count" className="sr-only">
            , {count}
          </span>
        ) : null
      ) : unread !== undefined ? (
        <span
          data-slot="nav-unread"
          className="inline-flex shrink-0 items-center rounded-full bg-success-strong px-space-1-5 py-px text-label-badge text-primary-foreground"
        >
          <span className="sr-only">,</span> {unread} <span className="sr-only">unread</span>
        </span>
      ) : count !== undefined ? (
        <span
          data-slot="nav-count"
          className="inline-flex shrink-0 items-center text-caption leading-4 text-muted-foreground"
        >
          <span className="sr-only">,</span> {count}
        </span>
      ) : null}
    </>
  );

  const withTooltip = (element: ReactElement) =>
    collapsed ? (
      <Tooltip>
        <TooltipTrigger asChild>{element}</TooltipTrigger>
        <TooltipContent side="right">{label}</TooltipContent>
      </Tooltip>
    ) : (
      element
    );

  if (disabled) {
    return withTooltip(
      <span data-slot="admin-nav-item" aria-disabled="true" className={classes}>
        {content}
      </span>,
    );
  }

  if (href) {
    return withTooltip(
      <Link
        href={href}
        data-slot="admin-nav-item"
        data-state={active ? "active" : "default"}
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className={classes}
      >
        {content}
      </Link>,
    );
  }

  return withTooltip(
    <button
      type="button"
      data-slot="admin-nav-item"
      data-state={active ? "active" : "default"}
      onClick={onClick}
      className={classes}
    >
      {content}
    </button>,
  );
}
