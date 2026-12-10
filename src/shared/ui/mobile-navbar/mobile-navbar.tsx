// client: the menu sheet (Radix Dialog) keeps focus, Escape and scroll lock in the browser
"use client";

import { useId, type ReactNode } from "react";
import { Avatar } from "@/shared/ui/avatar";
import { Icon } from "@/shared/ui/icon/icon";
import { RollText } from "@/shared/ui/roll-text";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/shared/ui/sheet";
import {
  BarSurface,
  Brand,
  type NavbarContact,
  type NavbarProfile,
  type NavSection,
} from "@/shared/ui/sticky-navbar/navbar-parts";

/*
 * The project focus look for elements without a border at rest (3px accent glow + 1px `ring` outline), as on
 * the Tab: `ring-focus` would add a 1px border and move the content.
 */
const focusGlow =
  "outline-none focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced focus-visible:outline-solid focus-visible:outline-1 focus-visible:outline-ring";

type MobileNavbarProps = {
  sections: NavSection[];
  /** The menu sheet is open (controlled). */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The section in view (from `useScrollSpy`): its menu row is active. */
  activeId?: string;
  /** Page scroll progress 0..1 (from `useScrollSpy`): the width of the top line. Default 0. */
  progress?: number;
  profile?: NavbarProfile;
  contact?: NavbarContact;
  /** The menu footer (Figma: Resume and Contact me buttons, socials, availability), page content. */
  footer?: ReactNode;
};

/*
 * Figma Sticky Navbar / Mobile 150:536: State=Closed 150:534 (390x56) and State=Open 158:432 (390x844).
 * Closed bar: the translucent surface of the desktop bar (BarSurface: `background` 85%, backdrop blur,
 * Shadow/xs, hairline, scroll progress line), padding 8/12/8/16, gap 8, items centred: the 28px picture and
 * the Heading/H4 name (Brand), a spacer, the Contact link (40px `primary` circle, 18px mail-01 in
 * `primary-foreground`) and the menu button (40px `background` circle, 1px `border`, 20px menu-01, named
 * "Open menu"). Neither is an Icon Button in Figma (circles; the Icon Button is a rounded square with an
 * `input` border), so both are drawn here. The menu button opens the right Sheet with MobileNavbarMenu;
 * Escape, the scrim, the Close button and a menu link close it, and focus returns to the menu button (Radix).
 */
export function MobileNavbar({
  sections,
  open,
  onOpenChange,
  activeId = "",
  progress = 0,
  profile,
  contact,
  footer,
}: MobileNavbarProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <div
        data-slot="mobile-navbar"
        className="sticky top-0 z-40 flex h-14 w-full items-center gap-space-2 py-space-2 pr-space-3 pl-space-4 backdrop-blur-sm"
      >
        <BarSurface progress={progress} />
        <div className="relative flex min-w-px flex-1 items-center gap-space-2">
          {profile ? <Brand profile={profile} /> : null}
        </div>
        {contact ? (
          <a
            href={contact.href}
            aria-label={contact.label}
            data-slot="mobile-navbar-contact"
            className={`relative flex size-10 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-pressed ${focusGlow}`}
          >
            <Icon name="mail-01" size={18} />
          </a>
        ) : null}
        <SheetTrigger asChild>
          <button
            type="button"
            aria-label="Open menu"
            data-slot="mobile-navbar-menu-button"
            className="relative flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground outline-none hover:bg-accent active:bg-border focus-visible:ring-focus"
          >
            <Icon name="menu-01" size={20} />
          </button>
        </SheetTrigger>
      </div>
      <SheetContent side="right" aria-describedby={undefined}>
        <MobileNavbarMenu
          sections={sections}
          activeId={activeId}
          profile={profile}
          contact={contact}
          footer={footer}
        />
      </SheetContent>
    </Sheet>
  );
}

type MobileNavbarMenuProps = {
  sections: NavSection[];
  activeId?: string;
  profile?: NavbarProfile;
  contact?: NavbarContact;
  footer?: ReactNode;
};

/*
 * The content of the right Sheet in State=Open 158:432 (the container is SheetContent side="right": 312 wide,
 * `background`, left `border`, Shadow/sheet). Render it inside a Sheet (it uses SheetTitle and SheetClose).
 * - Header 311x113: padding 56/16/16/20, gap 12, 1px `border` bottom; Avatar 40, the title stack (gap 2:
 *   Heading/H4 full name 19px line, Caption `muted-foreground` role 16px line); "Close (Esc)" 36x36 at
 *   (260, 12) (15px from the right, no token), radius md, 18px cancel-01, named "Close menu".
 * - Group label 311x40: padding 20/0/6/20, Mono/Eyebrow `muted-foreground` "ON THIS PAGE" (14px line), the
 *   name of the nav. (Overlay / Menu sheet 2025:1981 says "MENU"; the Open state is followed.)
 * - Nav: padding 0/12, gap 2; rows 288x44 (Figma's fixed width, 1px wider than the 287 content box), padding
 *   0/12/0/16, radius md, Label/Default `foreground` (20px line). Active: `muted` fill, Label/Default Strong
 *   (15 SemiBold) `brand-foreground`, a 4x22 `brand` line at (0, 11) with right corners 4. The rows are
 *   in-page anchors (`#<id>`, aria-current="location" on the active one) and close the sheet. `contact`
 *   with `menuLabel` adds the last row ("Let’s Talk").
 * - Spacer, then the footer slot in Figma's Footer box: 1px `border` top, padding 16/20/32, gap 14.
 * Rows have no Hover or Focus node: hover fills `muted`, focus is the project glow + outline.
 */
export function MobileNavbarMenu({
  sections,
  activeId = "",
  profile,
  contact,
  footer,
}: MobileNavbarMenuProps) {
  const labelId = useId();
  const rows = [
    ...sections.map((s) => ({ href: `#${s.id}`, label: s.label, active: s.id === activeId })),
    ...(contact?.menuLabel
      ? [{ href: contact.href, label: contact.menuLabel, active: false }]
      : []),
  ];
  return (
    <>
      <SheetTitle className="sr-only">Menu</SheetTitle>
      <div
        data-slot="mobile-menu-header"
        className="relative flex shrink-0 items-center gap-space-3 border-b border-border pt-space-14 pr-space-4 pb-space-4 pl-space-5"
      >
        {profile ? (
          <>
            {profile.avatar ? (
              <span aria-hidden="true" className="flex shrink-0">
                <Avatar src={profile.avatar} name={profile.fullName ?? profile.name} size={40} />
              </span>
            ) : null}
            <div
              data-slot="mobile-menu-title"
              className="flex min-w-px flex-1 flex-col items-start gap-space-0-5 whitespace-nowrap"
            >
              <p className="text-heading-h4 leading-[19px] text-foreground">
                {profile.fullName ?? profile.name}
              </p>
              {profile.role ? (
                <p className="text-caption leading-4 text-muted-foreground">{profile.role}</p>
              ) : null}
            </div>
          </>
        ) : null}
        <SheetClose asChild>
          <button
            type="button"
            aria-label="Close menu"
            data-slot="mobile-menu-close"
            className={`absolute top-space-3 right-[15px] flex size-9 cursor-pointer items-center justify-center rounded-md text-foreground hover:bg-accent ${focusGlow}`}
          >
            <Icon name="cancel-01" size={18} />
          </button>
        </SheetClose>
      </div>
      <div
        data-slot="mobile-menu-label"
        className="flex shrink-0 pt-space-5 pb-space-1-5 pl-space-5"
      >
        <p
          id={labelId}
          className="text-mono-eyebrow leading-[14px] whitespace-nowrap text-muted-foreground uppercase"
        >
          On this page
        </p>
      </div>
      <nav
        aria-labelledby={labelId}
        data-slot="mobile-menu-nav"
        className="flex shrink-0 flex-col gap-space-0-5 px-space-3"
      >
        {rows.map((row) => (
          <SheetClose asChild key={row.href}>
            <a
              href={row.href}
              aria-current={row.active ? "location" : undefined}
              data-slot="mobile-menu-row"
              className={[
                "relative flex h-11 w-[288px] shrink-0 items-center rounded-md pr-space-3 pl-space-4 text-label-default leading-5 hover:bg-muted",
                focusGlow,
                row.active ? "bg-muted font-semibold text-brand-foreground" : "text-foreground",
              ].join(" ")}
            >
              <RollText>{row.label}</RollText>
              {row.active ? (
                <span
                  aria-hidden="true"
                  data-slot="mobile-menu-active-line"
                  className="absolute top-[11px] left-0 h-[22px] w-1 rounded-r-xs bg-brand forced-colors:bg-[Highlight]"
                />
              ) : null}
            </a>
          </SheetClose>
        ))}
      </nav>
      <div className="flex-1" />
      {footer ? (
        <div
          data-slot="mobile-menu-footer"
          className="flex shrink-0 flex-col gap-space-3-5 border-t border-border px-space-5 pt-space-4 pb-space-8"
        >
          {footer}
        </div>
      ) : null}
    </>
  );
}
