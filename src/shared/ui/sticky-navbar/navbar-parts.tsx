import Link from "next/link";
import Image from "next/image";
import type { ImageSource } from "@/shared/lib/image-source";
import { RollText } from "@/shared/ui/roll-text";
import { R2Image } from "@/shared/ui/r2-image";

/** A page section the navbars link to (`#<id>`). */
export type NavSection = { id: string; label: string };

/**
 * The owner shown in the navbars: `name` next to the 28px picture in the bars ("Alex R."), and `fullName`
 * (falls back to `name`) and `role` in the mobile menu header ("Alex Rivera", "Software Engineer · Lisbon").
 */
export type NavbarProfile = {
  name: string;
  avatar?: ImageSource;
  fullName?: string;
  role?: string;
};

/**
 * The contact target: the desktop Contact button, the mobile bar's mail button (named `label`) and, with
 * `menuLabel`, the last row of the mobile menu (Figma "Let’s Talk").
 */
export type NavbarContact = { href: string; label: string; menuLabel?: string };

/*
 * The translucent bar surface shared by both sticky navbars (Figma 150:488 / 150:536): `background` at 85%
 * (the bar itself carries the 8px backdrop blur: Figma's "16px" background blur radius; CSS blur takes the
 * standard deviation, as Figma's own code says: backdrop-blur 8px), the 1px `border` hairline at the bottom
 * and the scroll progress line, all in one layer with Shadow/xs as a drop-shadow filter: Figma derives the
 * shadow from everything in the bar and lets it show through the 15% (a box-shadow is never painted under
 * its own box, and a filter on the element that has the backdrop-filter would hide the shadow behind its own
 * backdrop). Forced colors: the hairline becomes CanvasText, the line Highlight.
 */
export function BarSurface({ progress }: { progress: number }) {
  return (
    <span
      aria-hidden="true"
      data-slot="navbar-surface"
      className="pointer-events-none absolute inset-0 drop-shadow-xs"
    >
      <span data-slot="navbar-fill" className="absolute inset-0 bg-background/85" />
      <span
        data-slot="navbar-border"
        className="absolute inset-x-0 bottom-0 h-px bg-border forced-colors:bg-[CanvasText]"
      />
      <ScrollProgress progress={progress} />
    </span>
  );
}

/*
 * Figma "Scroll progress": a 2px line at the top, width = page scroll %, right corners 1px (no token), filled
 * with the accent ramp (`bg-scroll-progress` in scales.css: 600 transparent -> 600 at 35% -> 500 -> 300 -> 100;
 * Figma draws the green literals #16A34A, #22C55E, #86EFAC, #DCFCE7). Decorative: the
 * position is the browser's own scroll position (the surface is aria-hidden).
 */
export function ScrollProgress({ progress }: { progress: number }) {
  const p = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  return (
    <span
      data-slot="scroll-progress"
      style={{ width: `${Math.round(p * 100000) / 1000}%` }}
      className="pointer-events-none absolute top-0 left-0 h-0.5 rounded-r-[1px] bg-scroll-progress forced-colors:bg-[Highlight] forced-colors:bg-none"
    />
  );
}

/** Figma "Brand": the 28px round picture (decorative, the name is next to it), gap 8, the name in Heading/H4. */
export function Brand({ profile }: { profile: NavbarProfile }) {
  return (
    <Link href="/" data-slot="navbar-brand" className="flex shrink-0 items-center gap-space-2">
      {profile.avatar ? (
        <>
          {profile.avatar.src.startsWith("/") ? (
            <Image
              src={profile.avatar.src}
              width={profile.avatar.width}
              height={profile.avatar.height}
              alt=""
              sizes="28px"
              className="size-7 shrink-0 rounded-full object-cover"
            />
          ) : (
            // Remote (R2) pictures need the variant loader, which only a client component may hold.
            <R2Image
              src={profile.avatar.src}
              width={profile.avatar.width}
              height={profile.avatar.height}
              alt=""
              sizes="28px"
              className="size-7 shrink-0 rounded-full object-cover"
            />
          )}
        </>
      ) : null}
      <RollText
        data-slot="navbar-name"
        className="text-heading-h4 leading-[19px] whitespace-nowrap text-foreground"
      >
        {profile.name}
      </RollText>
    </Link>
  );
}
