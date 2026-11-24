// client: the live demo is interactive; the static open state needs its frame as the portal container
"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { useScrollSpy } from "@/shared/lib/use-scroll-spy";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { MobileNavbar, MobileNavbarMenu } from "@/shared/ui/mobile-navbar";
import { Sheet, SheetContent } from "@/shared/ui/sheet";
import {
  mobileNavbarDemoSections,
  mobileNavbarSections,
} from "@/shared/ui/mobile-navbar/mobile-navbar.figma";
import { galleryProfile } from "./sticky-navbar";

const contact = { href: "#mobile-navbar", label: "Contact", menuLabel: "Let’s Talk" };
const keepFocus = (e: Event) => e.preventDefault();

/*
 * Figma Footer content of State=Open 158:432 (page content, passed as the `footer` slot): Actions (Outline
 * "Resume" with file-01, Primary "Contact me" with mail-01, each flex 1, gap 8), Socials (GitHub, LinkedIn,
 * Facebook: 36px squares, radius lg, 1px `border`, 18px icons, gap 8) and Availability (8px `success` dot,
 * Caption "Open to work"). Built from existing parts for the gallery; the pixel comparison masks it.
 */
function FooterFixture() {
  const social =
    "flex size-9 items-center justify-center rounded-lg border border-border bg-background";
  return (
    <>
      <div className="flex items-start gap-space-2">
        <Button variant="outline" leadingIcon="file-01" className="min-w-px flex-1">
          Resume
        </Button>
        <Button variant="primary" leadingIcon="mail-01" className="min-w-px flex-1">
          Contact me
        </Button>
      </div>
      <div className="flex items-center gap-space-2">
        <a href="#mobile-navbar" aria-label="GitHub" className={social}>
          <Icon name="github" size={18} />
        </a>
        <a href="#mobile-navbar" aria-label="LinkedIn" className={social}>
          <Icon name="linkedin" size={18} />
        </a>
        <a href="#mobile-navbar" aria-label="Facebook" className={social}>
          <Icon name="facebook-01" size={18} />
        </a>
        <p className="flex min-w-px flex-1 items-center justify-end gap-space-1-5 text-caption leading-4 text-muted-foreground">
          <span aria-hidden="true" className="size-2 rounded-full bg-success" />
          Open to work
        </p>
      </div>
    </>
  );
}

/* Fixture only: Figma's whole-pixel name box (51; Chrome 51.16), pinned after mount as on the desktop bar. */
function usePinName(ref: React.RefObject<HTMLDivElement | null>) {
  useLayoutEffect(() => {
    const name = ref.current?.querySelector<HTMLElement>('[data-slot="navbar-name"]');
    if (name) name.style.width = "51px";
  }, [ref]);
}

function ClosedFixture() {
  const ref = useRef<HTMLDivElement>(null);
  usePinName(ref);
  return (
    // Figma renders State=Closed 394x60 on the `surface-subtle` frame fill, the bar at (2, 1).
    <div
      ref={ref}
      data-figma="mobile-navbar-closed"
      className="flex w-[394px] bg-surface-subtle px-0.5 pt-px pb-[3px]"
    >
      <MobileNavbar
        sections={mobileNavbarSections}
        open={false}
        onOpenChange={() => {}}
        progress={125 / 390}
        profile={galleryProfile}
        contact={contact}
      />
    </div>
  );
}

/*
 * State=Open 158:432 (390x844): a plain box for the bar, the `surface-subtle` page behind it, the scrim and the right Sheet
 * with the menu. The static sheet is an open, non-modal Sheet portalled into the frame (no focus trap, no
 * scroll lock, it does not take focus on load), docked in the frame instead of the viewport; the scrim is a
 * plain `overlay` layer at 45% like the Sheet's. The bar and the scrim are masked in the pixel comparison
 * (Figma's scrim is unbound #000 at 45%, docs/figma-issues.md).
 */
function OpenFixture() {
  const [frame, setFrame] = useState<HTMLDivElement | null>(null);
  return (
    <div
      ref={setFrame}
      data-figma="mobile-navbar-open"
      className="relative h-[844px] w-[390px] overflow-hidden bg-background [&_[data-slot=sheet-content]]:absolute [&_[data-slot=sheet-content]]:z-auto"
    >
      {/* The bar under the scrim is State=Closed's (its own baseline); it is left out here because the
          scrim region is masked and the sticky bar (z-40) would paint over the sheet. */}
      <div className="absolute inset-x-0 top-0 h-14 bg-background" />
      <div className="absolute inset-x-0 top-14 bottom-0 bg-surface-subtle" />
      <div aria-hidden="true" className="absolute inset-0 bg-overlay opacity-45" />
      {frame ? (
        <Sheet open modal={false}>
          <SheetContent
            side="right"
            container={frame}
            aria-describedby={undefined}
            onOpenAutoFocus={keepFocus}
            onCloseAutoFocus={keepFocus}
          >
            <MobileNavbarMenu
              sections={mobileNavbarSections}
              activeId="projects"
              profile={galleryProfile}
              contact={contact}
              footer={<FooterFixture />}
            />
          </SheetContent>
        </Sheet>
      ) : null}
    </div>
  );
}

function LiveDemo() {
  const [open, setOpen] = useState(false);
  const { activeId, progress } = useScrollSpy(mobileNavbarDemoSections.map((s) => s.id));
  return (
    // A 390-wide long fixture: the bar sticks to the viewport top while it scrolls by.
    <div data-figma="mobile-navbar-live" className="w-[390px] bg-muted">
      <MobileNavbar
        sections={mobileNavbarDemoSections}
        open={open}
        onOpenChange={setOpen}
        activeId={activeId}
        progress={progress}
        profile={galleryProfile}
        contact={{ href: "#m-blog", label: "Contact", menuLabel: "Let’s Talk" }}
        footer={<FooterFixture />}
      />
      {mobileNavbarDemoSections.map((s) => (
        <div
          key={s.id}
          id={s.id}
          className="flex h-[520px] scroll-mt-14 flex-col gap-space-3 border-b border-border bg-background p-space-5"
        >
          <h3 className="text-heading-h3">{s.label}</h3>
          <p className="text-body-default text-muted-foreground">Demo section #{s.id}</p>
        </div>
      ))}
    </div>
  );
}

export function MobileNavbarEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      <ClosedFixture />
      <OpenFixture />
      <LiveDemo />
    </div>
  );
}
