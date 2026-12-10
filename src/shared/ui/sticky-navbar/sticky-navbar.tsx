import { Button } from "@/shared/ui/button";
import { NavLink } from "@/shared/ui/nav-link";
import {
  BarSurface,
  Brand,
  type NavbarContact,
  type NavbarProfile,
  type NavSection,
} from "./navbar-parts";

type StickyNavbarProps = {
  sections: NavSection[];
  /** The section in view (from `useScrollSpy`); its link is active. No link is active when nothing matches. */
  activeId: string;
  /** Page scroll progress 0..1 (from `useScrollSpy`): the width of the top line. Default 0. */
  progress?: number;
  /** The brand at the left (Figma "Brand"); left out when not given. */
  profile?: NavbarProfile;
  /** The Contact button at the right (Figma Button, Primary); left out when not given. */
  contact?: NavbarContact;
  /** Accessible name of the section links' nav landmark. Default "Sections"; give each bar on a page its own. */
  label?: string;
};

/*
 * Figma Sticky Navbar / Desktop 150:488 (Active = Experience 150:354, Projects 150:379, GitHub 150:406,
 * Stack 150:433, Education 150:460, Blog 150:487), 896x56; full width on the page (124:341: 1440 wide, the
 * "Inner (max-w-4xl 896)" row centred). Sticky at the top of its scroll container.
 * - Surface: `background` 85% + backdrop blur + Shadow/xs + 1px `border` hairline (BarSurface).
 * - Inner: max width 896, padding 0/24, gap 16, items centred: Brand (28px picture, gap 8, Heading/H4 name),
 *   the Section links (fill, centred, gap 2, full bar height) and the Contact Button (Primary, 83x38).
 * - Section links are Nav Links in the bar layout: 56 high, padding 0/12, Label/Small `muted-foreground`;
 *   the active one Label/Strong `brand-foreground` with the 4px `brand` indicator flush with the hairline.
 *   They are in-page anchors (`#<id>`), so the active one has aria-current="location" (WAI-ARIA: the current
 *   location within a context, e.g. a table of contents), not "page": the page itself does not change.
 * - Scroll progress: the 2px top line, width = `progress` (ScrollProgress).
 * Figma clips the inner row and the links (overflow clip); here only horizontally, so the focus ring of a
 * section link is not cut at the bar's top and bottom edges.
 */
export function StickyNavbar({
  sections,
  activeId,
  progress = 0,
  profile,
  contact,
  label = "Sections",
}: StickyNavbarProps) {
  return (
    <div
      data-slot="sticky-navbar"
      className="sticky top-0 z-40 flex h-14 w-full justify-center backdrop-blur-sm"
    >
      <BarSurface progress={progress} />
      <div
        data-slot="sticky-navbar-inner"
        className="relative flex h-full w-full max-w-[896px] items-center gap-space-4 overflow-x-clip px-space-6"
      >
        {profile ? <Brand profile={profile} /> : null}
        <nav
          aria-label={label}
          data-slot="sticky-navbar-links"
          className="flex h-full min-w-px flex-1 items-center justify-center gap-space-0-5 overflow-x-clip"
        >
          {sections.map((s) => (
            <NavLink
              key={s.id}
              href={`#${s.id}`}
              active={s.id === activeId}
              current="location"
              layout="bar"
              indicatorId="sticky-nav"
            >
              {s.label}
            </NavLink>
          ))}
        </nav>
        {contact ? (
          <Button asChild variant="primary">
            <a href={contact.href}>{contact.label}</a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}
