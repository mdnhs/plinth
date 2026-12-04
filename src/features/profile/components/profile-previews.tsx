// client: sticky Live Hero & Google Search preview column for /admin/profile (96:2911)
"use client";

import Image from "next/image";
import { CoverBackgroundCanvas } from "@/features/cover-backgrounds/client";
import { r2ImageLoader } from "@/shared/lib/r2-image-loader";
import type { ThemeAccent } from "@/shared/lib/theme";
import { Icon } from "@/shared/ui/icon/icon";
import { initialsOf } from "@/shared/ui/avatar";
import type { ProfileEditable } from "../schemas/profile";
import { ProfileStatusPill } from "./profile-status-pill";
import { SOCIAL_PLATFORM_META } from "./social-meta";

export function ProfilePreviews({
  draft,
  avatarSrc,
  siteHost,
  accent,
  currentCompany,
}: {
  draft: ProfileEditable;
  avatarSrc: string | null;
  siteHost: string;
  accent?: ThemeAccent;
  currentCompany?: string | null;
}) {
  const displayName = draft.fullName.trim() || "Your name";
  const displayHeadline = draft.headline.trim() || "Your role or headline";
  const displayBio =
    draft.bio.trim() || "Add a short bio introducing what you build and focus on.";
  const activeSocials = draft.socialLinks.filter((link) => link.enabled);

  return (
    <div className="flex flex-col gap-space-4" data-slot="profile-previews">
      {/* Card / Hero preview (96:2912) */}
      <section
        aria-label="Live hero preview"
        className="overflow-hidden rounded-xl border border-border bg-card shadow-xs"
      >
        <div className="border-b border-border px-space-4 py-space-3-5">
          <h2 className="text-label-strong text-foreground">Live preview</h2>
        </div>

        <div className="flex flex-col">
          <div className="relative h-[84px] w-full bg-[#09090b]">
            <CoverBackgroundCanvas
              slug={draft.coverBgKey}
              config={draft.coverBgConfig}
              accent={accent}
              className="size-full"
            />
          </div>

          <div className="-mt-8 relative z-10 flex flex-col gap-space-3 px-space-4 pb-space-4">
            <div className="flex size-16 items-center justify-center overflow-hidden rounded-full border-2 border-card bg-brand-muted text-label-strong text-foreground shadow-xs">
              {avatarSrc ? (
                <Image
                  loader={avatarSrc.startsWith("/") ? undefined : r2ImageLoader}
                  src={avatarSrc}
                  width={64}
                  height={64}
                  alt={displayName}
                  sizes="64px"
                  className="size-full object-cover"
                />
              ) : (
                <span>{initialsOf(displayName) || "?"}</span>
              )}
            </div>

            <ProfileStatusPill
              showStatusBadge={draft.showStatusBadge}
              openToWork={draft.openToWork}
              currentCompany={currentCompany}
              fallbackText="Currently at current role"
            />

            <div className="flex flex-col gap-1">
              <div className="text-heading-h3 text-foreground">{displayName}</div>
              <div className="text-caption text-foreground-secondary">{displayHeadline}</div>
            </div>

            {activeSocials.length > 0 ? (
              <div className="flex flex-wrap items-center gap-space-1-5" aria-hidden="true">
                {activeSocials.slice(0, 6).map((item) => (
                  <span
                    key={item.id}
                    className="inline-flex size-7 items-center justify-center rounded-md border border-border bg-background text-foreground-secondary"
                  >
                    <Icon name={SOCIAL_PLATFORM_META[item.platform].icon} size={14} />
                  </span>
                ))}
              </div>
            ) : null}

            <p className="line-clamp-3 text-caption leading-4 text-foreground-secondary">
              {displayBio}
            </p>

            <div className="flex flex-wrap items-center gap-space-2 pt-0.5">
              <span className="inline-flex h-7 items-center rounded-md bg-primary px-space-2-5 text-label-badge text-primary-foreground">
                {draft.primaryCtaLabel.trim() || "Contact Me"}
              </span>
              <span className="inline-flex h-7 items-center rounded-md border border-input bg-background px-space-2-5 text-label-badge text-foreground">
                {draft.secondaryCtaLabel.trim() || "View Resume"}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Card / Search preview (96:2950) */}
      <section
        aria-label="How Google shows you preview"
        className="flex flex-col gap-space-1 rounded-xl border border-border bg-card p-space-4 shadow-xs"
      >
        <div className="text-label-xsmall tracking-wide text-muted-foreground uppercase">
          How Google shows you
        </div>
        <div className="truncate text-label-strong text-[#1a0dab] dark:text-[#8ab4f8]">
          {displayName} — {displayHeadline}
        </div>
        <div className="truncate text-caption text-brand-foreground">{siteHost}</div>
        <p className="line-clamp-2 text-caption leading-4 text-foreground-secondary">
          {displayBio}
        </p>
      </section>
    </div>
  );
}

