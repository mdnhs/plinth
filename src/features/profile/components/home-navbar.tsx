// client: watches the hero with an IntersectionObserver and drives the scroll-spy and the mobile menu sheet
"use client";

import { useEffect, useMemo, useState } from "react";
import { useScrollSpy } from "@/shared/lib/use-scroll-spy";
import { MobileNavbar } from "@/shared/ui/mobile-navbar";
import { StickyNavbar, type NavbarProfile, type NavSection } from "@/shared/ui/sticky-navbar";
import { HomeTopBar } from "./home-top-bar";

export type HomeNavbarProps = {
  /** The page sections that exist on `/` (never invented: only sections rendered on the page). */
  sections: NavSection[];
  profile: NavbarProfile;
  /** Element id the bar waits for: it appears once this element has left the viewport (`PRO-041`). */
  revealAfterId?: string;
  /** The published resume PDF for the top row's Resume button (PRO-048); disabled without one. */
  resumeHref?: string | null;
  /**
   * The contact target (MSG-043): the top row's Contact Me, the sticky bar's Contact, the 390 mail button and the
   * mobile menu's last row "Let’s Talk". Without it none of them is rendered (OD-91: no Contact until there is a
   * target).
   */
  contactHref?: string;
};

/**
 * The home page's navigation (`PRO-041`): the Phase 1 `StickyNavbar` from 768 and the `MobileNavbar` below it, both
 * fed by one `useScrollSpy`. Figma 124:341 says the bar "appears after the hero scrolls away": it is fixed at the top
 * and hidden (`invisible`, `inert`, out of the accessibility tree) while the hero is in the viewport, then slides in.
 * It also slides away on scroll down and back on scroll up. Above the hero the static top row (`HomeTopBar`, PRO-048) is in the page flow; its 390 menu button opens the same
 * menu sheet.
 */
export function HomeNavbar({
  sections,
  profile,
  revealAfterId = "hero",
  resumeHref,
  contactHref,
}: HomeNavbarProps) {
  const ids = useMemo(() => sections.map((s) => s.id), [sections]);
  const { activeId, progress } = useScrollSpy(ids);
  const [revealed, setRevealed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const target = document.getElementById(revealAfterId);
    if (!target) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setRevealed(!entry.isIntersecting);
    });
    observer.observe(target);
    return () => observer.disconnect();
  }, [revealAfterId]);

  // Scroll direction (modelled on iboxlab.com's header): the bar slides away while scrolling down and returns on
  // the first scroll up. Never while the menu sheet is open.
  const [scrollingDown, setScrollingDown] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (Math.abs(y - last) < 4) return;
      setScrollingDown(y > 400 && y > last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const visible = (revealed && !scrollingDown) || menuOpen;
  const contact = useMemo(
    () =>
      contactHref ? { href: contactHref, label: "Contact", menuLabel: "Let’s Talk" } : undefined,
    [contactHref],
  );

  return (
    <>
      {/* PRO-048: the static Figma navbar row above the hero; it scrolls away with the page. */}
      <HomeTopBar
        profile={profile}
        resumeHref={resumeHref}
        contactHref={contactHref}
        onOpenMenu={() => setMenuOpen(true)}
      />
      <div
        data-slot="home-navbar"
        data-revealed={visible ? "true" : "false"}
        inert={!visible}
        aria-hidden={visible ? undefined : true}
        className={`fixed inset-x-0 top-0 z-40 transition-[translate,opacity,visibility] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          visible ? "visible translate-y-0 opacity-100" : "invisible -translate-y-full opacity-0"
        }`}
      >
        <div className="hidden md:block">
          <StickyNavbar
            sections={sections}
            activeId={activeId}
            progress={progress}
            profile={profile}
            label="Page sections"
            contact={contact}
          />
        </div>
        <div className="md:hidden">
          <MobileNavbar
            sections={sections}
            open={menuOpen}
            onOpenChange={setMenuOpen}
            activeId={activeId}
            progress={progress}
            profile={profile}
            contact={contact}
          />
        </div>
      </div>
    </>
  );
}
