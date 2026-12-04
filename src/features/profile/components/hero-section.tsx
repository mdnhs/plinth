import Image from "next/image";
import { CoverBackgroundCanvas } from "@/features/cover-backgrounds/client";
import { r2ImageLoader } from "@/shared/lib/r2-image-loader";
import type { ThemeAccent } from "@/shared/lib/theme";
import { initialsOf } from "@/shared/ui/avatar";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import type { ProfileEditable, PublishedProfile } from "../schemas/profile";
import { ProfileStatusPill } from "./profile-status-pill";
import { SOCIAL_PLATFORM_META } from "./social-meta";

export type HeroProofStat = {
  value: string;
  label: string;
};

export type HeroSectionProps = {
  profile: PublishedProfile | (ProfileEditable & { avatarUrl: string | null; resumeUrl: string | null; currentCompany?: string | null });
  accent?: ThemeAccent;
  /** Registered homepage proof stats (`OD-84`); omitted until Experience/Projects/GitHub slices populate them. */
  proofStats?: HeroProofStat[];
  /** Primary CTA destination (default `/#contact` or `/contact`). */
  contactHref?: string;
};

function socialHref(platform: string, rawUrl: string): { href: string; external: boolean } {
  if (platform === "email") {
    const href = rawUrl.startsWith("mailto:") ? rawUrl : `mailto:${rawUrl}`;
    return { href, external: false };
  }
  return { href: rawUrl, external: true };
}

/**
 * Public portfolio Hero (`PRO-040`, Figma `54:3706` 1920, `2019:923` 1440, `65:2584` 768, `65:688` 390):
 * full-bleed mobile cover & 896px desktop column with diagonal hatch side borders, React Bits CoverBG,
 * overlapping 96/128px Avatar, Status pill, Headline + Location, Bold intro, Bio, Social IconButtons & CTAs.
 */
export function HeroSection({
  profile,
  accent,
  proofStats = [],
  contactHref = "#contact",
}: HeroSectionProps) {
  const enabledSocials = profile.socialLinks.filter((link) => link.enabled);

  return (
    <section
      id="hero"
      aria-label={profile.fullName}
      className="relative w-full border-b border-border bg-background"
    >
      {/* Subtle 28px diagonal side hatch stripes matching 1440 / 1920 / 768 Figma artboards */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 hidden w-7 border-r border-border bg-muted/40 md:block"
        style={{
          backgroundImage:
            "repeating-linear-gradient(135deg, var(--border-strong) 0 1px, transparent 1px 8px)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 hidden w-7 border-l border-border bg-muted/40 md:block"
        style={{
          backgroundImage:
            "repeating-linear-gradient(135deg, var(--border-strong) 0 1px, transparent 1px 8px)",
        }}
      />

      <div className="mx-auto w-full max-w-[896px] bg-background md:border-x md:border-border">
        {/* Cover banner (150 mobile / 200 tablet / 224 desktop) */}
        <div className="relative h-[150px] w-full overflow-hidden bg-[#09090b] md:h-[200px] lg:h-[224px]">
          <CoverBackgroundCanvas
            slug={profile.coverBgKey}
            config={profile.coverBgConfig}
            accent={accent}
            className="size-full"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/35 to-transparent"
          />
        </div>

        {/* Profile Body */}
        <div className="relative px-space-5 pb-space-8 md:px-space-8 md:pb-space-10">
          {/* Overlapping Avatar (96px mobile -> 128px tablet/desktop) */}
          <div className="-mt-12 relative z-10 flex size-24 items-center justify-center overflow-hidden rounded-full border-4 border-background bg-brand-muted text-heading-h2 text-foreground shadow-xs md:-mt-16 md:size-32">
            {profile.avatarUrl ? (
              <Image
                loader={r2ImageLoader}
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

          {/* Name row + Social buttons */}
          <div className="mt-space-4 flex flex-col gap-space-4 md:mt-space-5 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-col gap-space-2">
              <ProfileStatusPill
                showStatusBadge={profile.showStatusBadge}
                openToWork={profile.openToWork}
                currentCompany={profile.currentCompany}
              />

              <h1 className="text-heading-h1 text-foreground">{profile.fullName}</h1>

              {(profile.headline || profile.location) ? (
                <div className="flex flex-wrap items-center gap-x-space-2 gap-y-1 text-body-small text-foreground-secondary">
                  {profile.headline ? <span>{profile.headline}</span> : null}
                  {profile.headline && profile.location ? (
                    <span aria-hidden="true">·</span>
                  ) : null}
                  {profile.location ? (
                    <span className="inline-flex items-center gap-1.5">
                      <Icon name="location-01" size={16} />
                      <span>{profile.location}</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {enabledSocials.length > 0 ? (
              <nav aria-label="Social links" className="flex flex-wrap items-center gap-space-2-5">
                {enabledSocials.map((link) => {
                  const meta = SOCIAL_PLATFORM_META[link.platform];
                  const { href, external } = socialHref(link.platform, link.url);
                  return (
                    <a
                      key={link.id}
                      href={href}
                      aria-label={meta.label}
                      target={external ? "_blank" : undefined}
                      rel={external ? "noopener noreferrer" : undefined}
                      className="inline-flex size-11 shrink-0 items-center justify-center rounded-md border border-input bg-background text-foreground outline-none transition-colors hover:bg-accent active:bg-border focus-visible:ring-focus"
                    >
                      <Icon name={meta.icon} size={22} />
                    </a>
                  );
                })}
              </nav>
            ) : null}
          </div>

          {profile.tagline ? (
            <p className="mt-space-5 max-w-[720px] text-heading-h3 text-foreground">
              {profile.tagline}
            </p>
          ) : null}

          {profile.bio ? (
            <p className="mt-space-4 max-w-[740px] text-body-default leading-7 text-foreground-secondary">
              {profile.bio}
            </p>
          ) : null}

          {/* Primary & Secondary CTAs */}
          <div className="mt-space-6 flex flex-wrap items-center gap-space-3">
            <Button asChild>
              <a href={contactHref}>
                <Icon name="mail-01" size={16} />
                <span>{profile.primaryCtaLabel}</span>
              </a>
            </Button>

            {profile.resumeUrl ? (
              <Button asChild variant="outline">
                <a href={profile.resumeUrl} target="_blank" rel="noopener noreferrer">
                  <Icon name="file-01" size={16} />
                  <span>{profile.secondaryCtaLabel}</span>
                </a>
              </Button>
            ) : (
              <Button type="button" variant="outline" disabled>
                <Icon name="file-01" size={16} />
                <span>{profile.secondaryCtaLabel}</span>
              </Button>
            )}
          </div>

          {proofStats.length > 0 ? (
            <dl className="mt-space-8 grid grid-cols-2 gap-space-5 border-t border-border pt-space-6 md:grid-cols-4">
              {proofStats.map((stat) => (
                <div key={stat.label} className="flex flex-col gap-1">
                  <dt className="order-2 text-caption text-muted-foreground">{stat.label}</dt>
                  <dd className="order-1 text-heading-h3 text-foreground tabular-nums">
                    {stat.value}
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
