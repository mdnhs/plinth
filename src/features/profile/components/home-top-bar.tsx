import Image from "next/image";
import { initialsOf } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { R2Image } from "@/shared/ui/r2-image";
import type { NavbarProfile } from "@/shared/ui/sticky-navbar";
import { HatchStripes } from "./hatch-stripes";

export type HomeTopBarProps = {
  profile: NavbarProfile;
  /** The published resume PDF; without one the Resume button is disabled, as in the hero. */
  resumeHref?: string | null;
  contactHref: string;
  /** The 390 menu button: opens the menu sheet of the mobile navbar. */
  onOpenMenu: () => void;
};

/*
 * The static navbar row at the top of `/` (PRO-048): Figma `Row / Navbar` 1920 `54:3704`, 1440 `2019:914`,
 * 768 `65:2575`, 390 `65:679`. It scrolls away with the page; the sticky bar (PRO-047) takes over after the hero.
 * - Row: full width, 1px `border` bottom (69 = 68 + 1), the hatch stripes run through it from `lg`.
 * - Inner: the 896 column (`background`, 1px `border` sides from `lg`; full width at 768 and 390).
 * - Navbar: padding 14 / 20 (390), 14 / 32 (768), 14 / 24 (1440, 1920), space-between, items centred.
 * - Brand: 32px round photo (initials without one), gap 10, Heading/H4 short name ("Alex R.", OD-91).
 * - Actions (gap 8): Resume (Outline, 16px file-01; hidden at 390) and Contact Me (Primary, 16px mail-01);
 *   at 390 the 40px menu circle (1px `border`, 20px menu-01) that opens the menu sheet. The button widths are pinned
 *   to Figma (108 / 128): Chrome sets these Manrope labels about 1px narrower, which moved the actions by 0.7px.
 */
export function HomeTopBar({ profile, resumeHref, contactHref, onOpenMenu }: HomeTopBarProps) {
  const avatar = profile.avatar;
  return (
    <header
      data-slot="home-top-bar"
      className="relative w-full border-b border-border bg-background"
    >
      <HatchStripes slot="home-top-bar-stripe" />
      <div
        data-slot="home-top-bar-inner"
        className="relative mx-auto w-full max-w-[896px] bg-background lg:border-x lg:border-border"
      >
        <div
          data-slot="home-top-bar-row"
          className="flex items-center justify-between px-space-5 py-space-3-5 md:px-space-8 lg:px-space-6"
        >
          <div data-slot="home-top-bar-brand" className="flex shrink-0 items-center gap-space-2-5">
            <span
              data-slot="home-top-bar-avatar"
              className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-muted text-label-xsmall text-foreground"
            >
              {avatar ? (
                avatar.src.startsWith("/") ? (
                  <Image
                    src={avatar.src}
                    width={avatar.width}
                    height={avatar.height}
                    alt=""
                    sizes="32px"
                    className="size-full object-cover"
                  />
                ) : (
                  // Remote (R2) pictures need the variant loader, which only a client component may hold.
                  <R2Image
                    src={avatar.src}
                    width={avatar.width}
                    height={avatar.height}
                    alt=""
                    sizes="32px"
                    className="size-full object-cover"
                  />
                )
              ) : (
                <span aria-hidden="true">{initialsOf(profile.fullName ?? profile.name)}</span>
              )}
            </span>
            <span
              data-slot="home-top-bar-name"
              className="text-heading-h4 leading-[19px] whitespace-nowrap text-foreground"
            >
              {profile.name}
            </span>
          </div>
          <div data-slot="home-top-bar-actions" className="flex shrink-0 items-center gap-space-2">
            {resumeHref ? (
              <Button asChild variant="outline" className="w-[108px] max-md:hidden">
                <a href={resumeHref} target="_blank" rel="noopener noreferrer">
                  <Icon name="file-01" size={16} />
                  <span>Resume</span>
                </a>
              </Button>
            ) : (
              <Button type="button" variant="outline" disabled className="w-[108px] max-md:hidden">
                <Icon name="file-01" size={16} />
                <span>Resume</span>
              </Button>
            )}
            <Button asChild className="w-[128px]">
              <a href={contactHref}>
                <Icon name="mail-01" size={16} />
                <span>Contact Me</span>
              </a>
            </Button>
            <button
              type="button"
              aria-label="Open menu"
              data-slot="home-top-bar-menu"
              onClick={onOpenMenu}
              className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full border border-border bg-background text-foreground outline-none hover:bg-accent focus-visible:ring-focus md:hidden"
            >
              <Icon name="menu-01" size={20} />
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
