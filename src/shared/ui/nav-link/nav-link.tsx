// client: the active indicator slides between links with a motion shared layout animation
"use client";

import { motion } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { RollText } from "@/shared/ui/roll-text";

type NavLinkProps = {
  href: string;
  active?: boolean;
  /** aria-current value when active: "page" (default, a page link) or "location" (an in-page section link). */
  current?: "page" | "location";
  /**
   * "inline" (default): the 44px Nav Link box (13px vertical padding). "bar": fills the height of a bar and
   * centres the label (the Sticky Navbar links, 56 high, indicator flush with the bar's bottom hairline).
   */
  layout?: "inline" | "bar";
  /** Links of one bar that share an id slide a single indicator between them (motion `layoutId`). */
  indicatorId?: string;
  children: ReactNode;
};

/*
 * Figma Nav Link 39:235. Hover = foreground text, Active = SemiBold brand-foreground with a 4px brand
 * indicator, Focus = ring-focus. ring-focus adds a 1px border, so focus takes -1px margin: the box grows
 * to the Figma Focus size (51x46) without moving the text or the neighbours.
 * Plain strings, not cn: tailwind-merge treats text-label-* and text-<colour> as conflicting and drops one.
 * py-[13px]: Figma pads 13px (44px box around an 18px line), which is not a spacing token; kept as
 * Figma's exact value and logged in docs/figma-issues.md ("Nav Link vertical padding").
 */
export function NavLink({
  href,
  active = false,
  current = "page",
  layout = "inline",
  indicatorId,
  children,
}: NavLinkProps) {
  return (
    <Link
      href={href}
      data-slot="nav-link"
      aria-current={active ? current : undefined}
      className={[
        "relative inline-flex rounded-md px-space-3 whitespace-nowrap transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] outline-none focus-visible:-m-px focus-visible:ring-focus",
        layout === "bar" ? "h-full items-center" : "py-[13px]",
        active
          ? "text-label-strong text-brand-foreground"
          : "text-label-small text-muted-foreground hover:text-foreground focus-visible:text-foreground",
      ].join(" ")}
    >
      {!active && typeof children === "string" ? <RollText>{children}</RollText> : children}
      {active ? (
        <motion.span
          data-indicator
          aria-hidden="true"
          layoutId={indicatorId}
          transition={{ type: "spring", stiffness: 260, damping: 28 }}
          className="absolute right-space-3 bottom-0 left-space-3 h-1 rounded-t-xs bg-brand"
        />
      ) : null}
    </Link>
  );
}
