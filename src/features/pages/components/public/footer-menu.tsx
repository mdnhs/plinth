import { NavLink } from "@/shared/ui/nav-link";
import type { FooterLink } from "../../schemas/pages";

/**
 * The footer section menu (PGS-062, OD-215): Figma `Footer nav` `63:1093` (padding left 20 / right 32 / bottom 24;
 * 390 `65:4965`: left 8 / right 20) holding `Section menu` `63:1094` (gap 4; it wraps at 390, rows touching) of Nav
 * Link instances (`39:235`, 44 high, Label/Small `muted-foreground`, hover `foreground`, focus ring). A nav labelled
 * "Footer"; the caller leaves it out with no item.
 */
export function FooterMenu({ links }: { links: FooterLink[] }) {
  return (
    <nav
      aria-label="Footer"
      data-slot="site-footer-nav"
      className="flex w-full pr-space-5 pb-space-6 pl-space-2 md:pr-space-8 md:pl-space-5"
    >
      <ul data-slot="site-footer-menu" className="flex flex-wrap items-center gap-x-space-1">
        {links.map((link) => (
          <li key={link.id} className="flex">
            <NavLink href={link.href}>{link.label}</NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
