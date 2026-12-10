import type { CSSProperties } from "react";
import { CoverBackgroundCanvas } from "@/features/cover-backgrounds/client";
import { R2Image } from "@/shared/ui/r2-image";
import { initialsOf } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { CountUp } from "@/shared/ui/count-up";
import { Magnetic, Parallax } from "@/shared/ui/motion-in";
import { RollIcon } from "@/shared/ui/roll-icon";
import { RollText } from "@/shared/ui/roll-text";
import { RevealWords } from "@/shared/ui/reveal-words";
import type { PublishedProfile } from "../schemas/profile";
import type { HeroProofStat } from "../server/queries";
import { ProfileStatusPill } from "./profile-status-pill";
import { SOCIAL_PLATFORM_META } from "./social-meta";

export type HeroSectionProps = {
  profile: PublishedProfile;
  /** A preset name or a custom `#rrggbb` colour. */
  accent?: string;
  /** Proof stats from the registered slice sources (`OD-84`); the row is hidden while there are none. */
  proofStats?: HeroProofStat[];
  /** Primary CTA destination; without it the primary CTA is not rendered (MSG-043). */
  contactHref?: string;
};

function fadeDelay(seconds: number): CSSProperties {
  return { "--fade-delay": `${seconds}s` } as CSSProperties;
}

function socialHref(platform: string, rawUrl: string): { href: string; external: boolean } {
  if (platform === "email") {
    const href = rawUrl.startsWith("mailto:") ? rawUrl : `mailto:${rawUrl}`;
    return { href, external: false };
  }
  return { href: rawUrl, external: true };
}

/**
 * Public portfolio Hero (`PRO-040`): Figma `Row / Hero` 1920 `54:3706`, 1440 `2019:923`, 768 `65:2584`, 390 `65:688`.
 * - Inner column: max 896 with 1px `border` sides from `lg` (at 768 and 390 the column is the full width).
 * - Cover: 150 (390) / 200 (768) / 224 (1440) high, the React Bits background over the `accent-950` fill.
 * - Profile section (`2019:1841` / `65:1606`): padding 80/32/40 (64/20/40 at 390), column gap 20; the 128px (96px)
 *   avatar with a 5px `background` ring overlaps the cover by half.
 * - Name row: Identity (gap 10: status badge, H1 name (H2 at 390), Role & location) and the social Icon Buttons
 *   (44, gap 10), centred in one row from 768 (gap 24), stacked with gap 20 at 390.
 * - Role & location: Label/Default role, a Body/Default "•" and the 20px location-01 + Body/Default location (gap 6);
 *   at 390 the dot is hidden and the location takes its own line (4px row gap).
 * - Tagline Heading/H3 (H4 at 390) and bio Body/Large (Body/Default at 390), full column width (830 / 350).
 * - CTA buttons (gap 12), then the Proof stats: 1px `border` top, padding-top 20, four equal columns divided by 1px
 *   `border` lines (padding 20 each side of a divider); at 390 a 2x2 wrap of 168px stats with gap 12, no dividers.
 */
export function HeroSection({ profile, accent, proofStats = [], contactHref }: HeroSectionProps) {
  const enabledSocials = profile.socialLinks.filter((link) => link.enabled);

  return (
    <section
      id="hero"
      aria-label={profile.fullName}
      className="relative w-full border-b border-border"
    >
      <div
        data-slot="hero-inner"
        className="relative mx-auto w-full max-w-[896px] bg-background lg:border-x lg:border-border"
      >
        <div
          data-slot="hero-cover"
          className="relative h-[150px] w-full overflow-hidden bg-accent-950 md:h-[200px] lg:h-[224px]"
        >
          <Parallax className="absolute inset-x-0 -top-[60px] bottom-0">
            <CoverBackgroundCanvas
              slug={profile.coverBgKey}
              config={profile.coverBgConfig}
              accent={accent}
              className="size-full"
            />
          </Parallax>
        </div>

        <div
          data-slot="hero-profile"
          className="relative flex flex-col items-start gap-space-5 px-space-5 pt-space-16 pb-space-10 md:px-space-8 md:pt-space-20"
        >
          <div
            data-slot="hero-avatar"
            style={fadeDelay(0)}
            className="fade-up absolute top-[-48px] left-space-5 flex size-24 items-center justify-center overflow-hidden rounded-full border-[5px] border-background bg-brand-muted text-heading-h2 text-foreground md:top-[-64px] md:left-space-8 md:size-32"
          >
            {profile.avatarUrl ? (
              <R2Image
                src={profile.avatarUrl}
                width={128}
                height={128}
                alt={profile.fullName}
                priority
                sizes="(max-width: 767px) 96px, 128px"
                className="size-full object-cover"
              />
            ) : (
              <span aria-hidden="true">{initialsOf(profile.fullName) || "?"}</span>
            )}
          </div>

          <div
            data-slot="hero-name-row"
            className="flex w-full flex-col items-start gap-space-5 md:flex-row md:items-center md:gap-space-6"
          >
            <div
              data-slot="hero-identity"
              className="flex w-full min-w-0 flex-col items-start gap-space-2-5 md:flex-1"
            >
              <div className="fade-up" style={fadeDelay(0.1)}>
                <ProfileStatusPill
                  showStatusBadge={profile.showStatusBadge}
                  openToWork={profile.openToWork}
                  currentCompany={profile.currentCompany}
                />
              </div>

              <h1
                data-slot="hero-name"
                className="text-heading-h2 text-foreground md:text-heading-h1"
              >
                <RevealWords>{profile.fullName}</RevealWords>
              </h1>

              {profile.headline || profile.location ? (
                <div
                  data-slot="hero-role-location"
                  style={fadeDelay(0.35)}
                  className="fade-up flex w-full flex-col items-start gap-space-1 md:flex-row md:flex-wrap md:items-center md:gap-x-space-2 md:gap-y-space-1"
                >
                  {profile.headline ? (
                    <span
                      data-slot="hero-role"
                      className="text-label-default leading-5 text-muted-foreground"
                    >
                      {profile.headline}
                    </span>
                  ) : null}
                  {profile.headline && profile.location ? (
                    <span
                      aria-hidden="true"
                      data-slot="hero-role-dot"
                      className="hidden text-body-default text-muted-foreground md:inline"
                    >
                      •
                    </span>
                  ) : null}
                  {profile.location ? (
                    <span
                      data-slot="hero-location"
                      className="inline-flex items-center gap-space-1-5 text-body-default text-muted-foreground"
                    >
                      <Icon name="location-01" size={20} />
                      <span>{profile.location}</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {enabledSocials.length > 0 ? (
              <nav
                aria-label="Social links"
                data-slot="hero-socials"
                className="flex shrink-0 items-start gap-space-2-5"
              >
                {enabledSocials.map((link, index) => {
                  const meta = SOCIAL_PLATFORM_META[link.platform];
                  const { href, external } = socialHref(link.platform, link.url);
                  return (
                    <a
                      key={link.id}
                      style={fadeDelay(0.4 + index * 0.08)}
                      href={href}
                      aria-label={meta.label}
                      target={external ? "_blank" : undefined}
                      rel={external ? "noopener noreferrer" : undefined}
                      className="fade-up inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-input bg-background text-foreground outline-none transition-colors duration-200 hover:bg-accent focus-visible:ring-focus active:bg-border"
                    >
                      <RollIcon>
                        <Icon name={meta.icon} size={22} />
                      </RollIcon>
                    </a>
                  );
                })}
              </nav>
            ) : null}
          </div>

          {profile.tagline ? (
            <p
              data-slot="hero-tagline"
              className="w-full text-heading-h4 text-foreground md:text-heading-h3"
            >
              <RevealWords delay={0.35}>{profile.tagline}</RevealWords>
            </p>
          ) : null}

          {profile.bio ? (
            <p
              data-slot="hero-bio"
              style={fadeDelay(0.55)}
              className="fade-up w-full text-body-default text-foreground-secondary md:text-body-large"
            >
              {profile.bio}
            </p>
          ) : null}

          <div
            data-slot="hero-ctas"
            style={fadeDelay(0.65)}
            className="fade-up flex flex-wrap items-center gap-space-3"
          >
            {contactHref ? (
              <Magnetic>
                <Button asChild>
                  <a href={contactHref}>
                    <Icon name="mail-01" size={16} />
                    <RollText>{profile.primaryCtaLabel}</RollText>
                  </a>
                </Button>
              </Magnetic>
            ) : null}

            {profile.resumeUrl ? (
              <Magnetic>
                <Button asChild variant="outline">
                  <a href={profile.resumeUrl} target="_blank" rel="noopener noreferrer">
                    <Icon name="file-01" size={16} />
                    <RollText>{profile.secondaryCtaLabel}</RollText>
                  </a>
                </Button>
              </Magnetic>
            ) : (
              <Button type="button" variant="outline" disabled>
                <Icon name="file-01" size={16} />
                <RollText>{profile.secondaryCtaLabel}</RollText>
              </Button>
            )}
          </div>

          {proofStats.length > 0 ? (
            <dl
              data-slot="hero-proof-stats"
              style={fadeDelay(0.75)}
              className="fade-up flex w-full flex-wrap items-start gap-space-3 border-t border-border pt-space-5 md:flex-nowrap md:gap-0"
            >
              {proofStats.map((stat) => (
                <div
                  key={stat.label}
                  data-slot="hero-proof-stat"
                  className="flex w-[168px] flex-col items-start gap-0.5 md:w-auto md:min-w-px md:flex-1 md:px-space-5 md:first:pl-0 md:last:pr-0 md:not-first:border-l md:not-first:border-border"
                >
                  <dt className="order-2 w-full text-caption leading-4 text-muted-foreground">
                    {stat.label}
                  </dt>
                  <dd className="order-1 text-display-stat whitespace-nowrap text-foreground tabular-nums">
                    <CountUp value={stat.value} />
                  </dd>
                </div>
              ))}
            </dl>
          ) : null}
        </div>
      </div>
    </section>
  );
}
