// client: forwards tab clicks for dirty navigation guard
"use client";

import type { MouseEvent } from "react";
import Link from "next/link";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

export type MobileTabBarItem = {
  id: string;
  label: string;
  icon: IconName;
  href: string;
  unread?: number;
};

export type MobileTabBarProps = {
  items: readonly MobileTabBarItem[];
  activeId: string;
  onSelect?: (href: string, event: MouseEvent<HTMLAnchorElement>) => void;
  className?: string;
};

/**
 * Bottom navigation bar for viewports below `lg` (`ADM-015..018`, Figma `107:4909`).
 * Renders the 4 top-level hubs with a 58x30 `brand-muted` active pill and safe-area padding.
 */
export function MobileTabBar({ items, activeId, onSelect, className }: MobileTabBarProps) {
  return (
    <div
      data-slot="mobile-tab-bar"
      className={[
        "w-full border-t border-border bg-background pb-[env(safe-area-inset-bottom)]",
        className,
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <nav
        aria-label="Mobile admin"
        data-slot="mobile-tab-bar-nav"
        className="grid h-[66px] grid-cols-4 px-space-2 pt-space-2 pb-space-1"
      >
        {items.map((item) => {
          const active = item.id === activeId;
          const showUnread = typeof item.unread === "number" && item.unread > 0;
          return (
            <Link
              key={item.id}
              href={item.href}
              data-slot="mobile-tab"
              data-active={active ? "true" : "false"}
              aria-current={active ? "page" : undefined}
              onClick={(e) => onSelect?.(item.href, e)}
              className="flex h-[54px] flex-col-reverse items-center justify-center gap-space-1 rounded-lg outline-none select-none focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-ring focus-visible:focus-forced"
            >
              <span
                data-slot="mobile-tab-label"
                className={[
                  "text-label-xsmall leading-4",
                  active ? "font-semibold text-foreground" : "text-muted-foreground",
                ].join(" ")}
              >
                {item.label}
              </span>
              <span
                data-slot="mobile-tab-pill"
                className={[
                  "relative flex h-[30px] w-[58px] items-center justify-center rounded-full transition-colors",
                  active
                    ? "bg-brand-muted text-foreground"
                    : "text-muted-foreground",
                ].join(" ")}
              >
                <Icon name={item.icon} size={22} />
                {showUnread ? (
                  <span
                    data-slot="mobile-tab-unread"
                    className="absolute -top-[3px] left-space-8 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-lg border-2 border-background bg-brand-foreground text-label-badge-small text-primary-foreground"
                  >
                    <span className="sr-only">,</span> {item.unread}{" "}
                    <span className="sr-only">unread</span>
                  </span>
                ) : null}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
