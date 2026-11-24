// client: the live demo follows the page scroll with useScrollSpy; the fixtures pin widths after mount
"use client";

import { useLayoutEffect, useRef } from "react";
import { useScrollSpy } from "@/shared/lib/use-scroll-spy";
import { StickyNavbar } from "@/shared/ui/sticky-navbar";
import {
  stickyNavbarDemoSections,
  stickyNavbarSections,
  stickyNavbarVariants,
  type StickyNavbarVariant,
} from "@/shared/ui/sticky-navbar/sticky-navbar.figma";

// The owner picture is the local copy of the nodes' temporary image asset (as for the Avatar).
export const galleryProfile = {
  name: "Alex R.",
  fullName: "Alex Rivera",
  role: "Software Engineer · Lisbon",
  avatar: { src: "/design-system/avatar-owner.png", width: 192, height: 192, alt: "" },
};

/*
 * Fixture only: Figma text boxes are whole pixels, Chrome's fractional (the name "Alex R." is 51 in Figma,
 * 51.16 in Chrome), so the node widths of the six links, the brand name (51) and the Contact button (83x38;
 * Chrome's normal line height makes it 37.76 high) are pinned after mount; the centred links then sit at
 * Figma's x (including its half pixels). The components themselves are not pinned.
 */
function usePins(ref: React.RefObject<HTMLDivElement | null>, links: readonly number[]) {
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    root.querySelectorAll<HTMLElement>('[data-slot="nav-link"]').forEach((a, i) => {
      a.style.width = `${links[i]}px`;
    });
    const name = root.querySelector<HTMLElement>('[data-slot="navbar-name"]');
    if (name) name.style.width = "51px";
    const button = root.querySelector<HTMLElement>('[data-slot="button"]');
    if (button) {
      button.style.width = "83px";
      button.style.height = "38px";
    }
  }, [ref, links]);
}

function Variant({ v }: { v: StickyNavbarVariant }) {
  const ref = useRef<HTMLDivElement>(null);
  usePins(ref, v.links);
  return (
    // Figma renders each variant 900x60 on the `surface-subtle` frame fill, the bar at (2, 1); Education and
    // Blog render 930 wide because their progress line (1094 and 1296 px) overflows the 896 bar.
    <div
      ref={ref}
      data-figma={`sticky-navbar-${v.name}`}
      className={`flex bg-surface-subtle pt-px pb-[3px] pl-0.5 ${v.renderWidth === 930 ? "w-[930px] pr-[32px]" : "w-[900px] pr-0.5"}`}
    >
      <StickyNavbar
        sections={stickyNavbarSections}
        activeId={v.activeId}
        progress={Math.min(1, v.progressPx / 896)}
        profile={galleryProfile}
        contact={{ href: "#sticky-navbar", label: "Contact" }}
        label={`Sections (${v.name} example)`}
      />
    </div>
  );
}

function LiveDemo() {
  const ids = stickyNavbarDemoSections.map((s) => s.id);
  const { activeId, progress } = useScrollSpy(ids);
  return (
    // A long fixture: the bar sticks to the top of the viewport while this block scrolls by, the active link
    // follows the section in view, the top line follows the page scroll.
    <div data-figma="sticky-navbar-live" className="w-full bg-muted">
      <StickyNavbar
        sections={stickyNavbarDemoSections}
        activeId={activeId}
        progress={progress}
        profile={galleryProfile}
        contact={{ href: "#demo-blog", label: "Contact" }}
      />
      {stickyNavbarDemoSections.map((s) => (
        <div
          key={s.id}
          id={s.id}
          className="mx-auto flex h-[640px] max-w-[896px] scroll-mt-14 flex-col gap-space-4 border-b border-border bg-background p-space-8"
        >
          <h3 className="text-heading-h3">{s.label}</h3>
          <p className="text-body-default text-muted-foreground">Demo section #{s.id}</p>
        </div>
      ))}
    </div>
  );
}

export function StickyNavbarEntry() {
  return (
    <div className="flex flex-col items-start gap-space-4">
      {stickyNavbarVariants.map((v) => (
        <Variant key={v.name} v={v} />
      ))}
      <LiveDemo />
    </div>
  );
}
