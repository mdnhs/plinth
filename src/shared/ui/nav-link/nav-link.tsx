import Link from "next/link";
import type { ReactNode } from "react";

type NavLinkProps = { href: string; active?: boolean; children: ReactNode };

/*
 * Figma Nav Link 39:235. Hover = foreground text, Active = SemiBold brand-foreground with a 4px brand
 * indicator, Focus = ring-focus. ring-focus adds a 1px border, so focus takes -1px margin: the box grows
 * to the Figma Focus size (51x46) without moving the text or the neighbours.
 * Plain strings, not cn: tailwind-merge treats text-label-* and text-<colour> as conflicting and drops one.
 * py-[13px]: Figma pads 13px (44px box around an 18px line), which is not a spacing token; kept as
 * Figma's exact value and logged in docs/figma-issues.md ("Nav Link vertical padding").
 */
export function NavLink({ href, active = false, children }: NavLinkProps) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={[
        "relative inline-flex rounded-md px-space-3 py-[13px] whitespace-nowrap outline-none focus-visible:-m-px focus-visible:ring-focus",
        active
          ? "text-label-strong text-brand-foreground"
          : "text-label-small text-muted-foreground hover:text-foreground focus-visible:text-foreground",
      ].join(" ")}
    >
      {children}
      {active ? (
        <span
          data-indicator
          aria-hidden="true"
          className="absolute right-space-3 bottom-0 left-space-3 h-1 rounded-t-xs bg-brand"
        />
      ) : null}
    </Link>
  );
}
