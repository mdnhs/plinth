// client: forwards interactive navigation and sign-out handlers to Link and button
"use client";

import type { MouseEvent } from "react";
import type { ImageSource } from "@/shared/lib/image-source";
import { Avatar } from "@/shared/ui/avatar";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";
import { AdminNavItem } from "@/shared/ui/admin/nav-item";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/shared/ui/tooltip";

export type AdminSidebarItem = {
  label: string;
  icon: IconName;
  href: string;
  count?: number;
  unread?: number;
  disabled?: boolean;
};

export type AdminSidebarGroup = {
  label: string;
  items: readonly AdminSidebarItem[];
};

export type AdminSidebarProps = {
  owner: { name: string; role?: string; avatar?: ImageSource };
  primaryItem: AdminSidebarItem;
  groups: readonly AdminSidebarGroup[];
  site: { label?: string; domain: string; href: string };
  activeHref?: string;
  onNavigate?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
  onSignOut?: () => void;
  /** Icon rail state (ADM-018, OD-123): owner addition, Figma draws only the expanded sidebar. */
  collapsed?: boolean;
  id?: string;
  className?: string;
};

/*
 * Figma Admin / Sidebar 89:893 (256x900): white `background`, 1px right `border`. Account header (p 16,
 * gap 10): 36px Avatar + name (Label/Strong) + "Portfolio admin" (Caption). Navigation (px 12, py 8, gap 20)
 * with `<nav aria-label="Admin">` and uppercase group headings (`text-label-group`, pl 10, pb 6). Footer
 * (border-t, p 12, gap 4): muted site status card (radius lg, p 10, gap 10, 8px Halo/success dot) and Sign out.
 * Collapsed (owner addition, OD-123; not in Figma): a 64px icon rail. Avatar centred (px 14), names, group
 * headings and counts visually hidden but kept for screen readers, items 40x36 with a right-side Tooltip, the
 * status card as a 40x40 tile with its live dot. The width animates (200ms; 0s under reduced motion).
 */
export function AdminSidebar({
  owner,
  primaryItem,
  groups,
  site,
  activeHref,
  onNavigate,
  onSignOut,
  collapsed = false,
  id,
  className,
}: AdminSidebarProps) {
  const isItemActive = (href: string) =>
    activeHref === href || (href !== "/admin" && Boolean(activeHref?.startsWith(`${href}/`)));

  const siteStatus = (
    <a
      href={site.href}
      target="_blank"
      rel="noopener noreferrer"
      data-slot="admin-site-status"
      className={
        collapsed
          ? "flex size-10 items-center justify-center rounded-lg bg-muted outline-none hover:bg-accent focus-visible:ring-focus"
          : "flex w-full items-center gap-space-2-5 rounded-lg bg-muted p-space-2-5 outline-none hover:bg-accent focus-visible:ring-focus"
      }
    >
      <span
        data-slot="admin-live-dot"
        aria-hidden="true"
        className="size-2 shrink-0 rounded-full bg-brand shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)]"
      />
      <span className={collapsed ? "sr-only" : "flex min-w-px flex-1 flex-col"}>
        <span className="truncate text-label-small leading-[18px] text-foreground">
          {site.label ?? "Site is live"}
        </span>
        <span className="truncate text-caption leading-4 text-muted-foreground">{site.domain}</span>
      </span>
      {collapsed ? null : (
        <Icon name="arrow-up-right-01" size={16} className="text-muted-foreground" />
      )}
    </a>
  );

  return (
    <div
      id={id}
      data-slot="admin-sidebar"
      data-state={collapsed ? "collapsed" : "expanded"}
      className={[
        "flex shrink-0 flex-col overflow-hidden border-r border-border bg-background transition-[width] duration-200 ease-out",
        collapsed ? "w-space-16" : "w-[256px]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div
        data-slot="admin-sidebar-account"
        className={
          collapsed
            ? "flex items-center px-space-3-5 py-space-4"
            : "flex items-center gap-space-2-5 p-space-4"
        }
      >
        <span aria-hidden="true" className="flex shrink-0">
          <Avatar src={owner.avatar} name={owner.name} size={36} />
        </span>
        <div className={collapsed ? "sr-only" : "flex min-w-px flex-1 flex-col"}>
          <span className="truncate text-label-strong leading-[19px] text-foreground">
            {owner.name}
          </span>
          <span className="truncate text-caption leading-4 text-muted-foreground">
            {owner.role ?? "Portfolio admin"}
          </span>
        </div>
      </div>

      <nav
        aria-label="Admin"
        className="flex min-h-px flex-1 flex-col gap-space-5 overflow-y-auto px-space-3 py-space-2"
      >
        <div className="flex flex-col gap-space-0-5">
          <AdminNavItem
            label={primaryItem.label}
            icon={primaryItem.icon}
            href={primaryItem.href}
            active={isItemActive(primaryItem.href)}
            count={primaryItem.count}
            unread={primaryItem.unread}
            disabled={primaryItem.disabled}
            collapsed={collapsed}
            onClick={(e) => onNavigate?.(primaryItem.href, e as MouseEvent<HTMLAnchorElement>)}
          />
        </div>
        {groups.map((group) => (
          <div key={group.label} className="flex flex-col gap-space-0-5">
            <h2
              className={
                collapsed
                  ? "sr-only"
                  : "pb-space-1-5 pl-space-2-5 text-label-group text-foreground-secondary uppercase"
              }
            >
              {group.label}
            </h2>
            {group.items.map((item) => (
              <AdminNavItem
                key={item.href}
                label={item.label}
                icon={item.icon}
                href={item.href}
                active={isItemActive(item.href)}
                count={item.count}
                unread={item.unread}
                disabled={item.disabled}
                collapsed={collapsed}
                onClick={(e) => onNavigate?.(item.href, e as MouseEvent<HTMLAnchorElement>)}
              />
            ))}
          </div>
        ))}
      </nav>

      <div
        data-slot="admin-sidebar-footer"
        className="flex flex-col gap-space-1 border-t border-border p-space-3"
      >
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>{siteStatus}</TooltipTrigger>
            <TooltipContent side="right">{site.label ?? "Site is live"}</TooltipContent>
          </Tooltip>
        ) : (
          siteStatus
        )}
        <AdminNavItem label="Sign out" icon="logout-01" collapsed={collapsed} onClick={onSignOut} />
      </div>
    </div>
  );
}
