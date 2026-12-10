import Link from "next/link";
import { RevealWords } from "@/shared/ui/reveal-words";
import { Suspense } from "react";
import { isEmptyRichText } from "@/shared/lib/rich-text/normalize";
import { Button } from "@/shared/ui/button";
import { DetailGallery } from "@/shared/ui/gallery";
import { Icon } from "@/shared/ui/icon/icon";
import { OrgLogo } from "@/shared/ui/org-logo";
import { RichTextContent } from "@/shared/ui/rich-text-content";
import { formatMonth, formatPeriod } from "../../lib/period";
import type { PublicExperience } from "../../schemas/experience";
import { HatchRow, PageRow } from "./page-row";

export type ExperienceDetailProps = {
  role: PublicExperience;
  next: { role: PublicExperience; sub: string } | null;
};

/** The cover tile's chip: `CAPTION · MON YYYY` of the role's start, only when the cover has a caption (OD-105). */
function galleryChip(caption: string | undefined, month: string): string | null {
  return caption ? `${caption} · ${month}`.toUpperCase() : null;
}

function PresentText({ text }: { text: string }) {
  return (
    <>
      {text.split(/(\bPresent\b)/).map((part, i) =>
        part === "Present" ? (
          <span key={i} className="text-brand-foreground">
            {part}
          </span>
        ) : (
          part
        ),
      )}
    </>
  );
}

/**
 * `/experience/[slug]` (EXP-064): Figma 1440 `2062:6243`, 1920 `62:776`, 768 `2062:6559`, 390 `2062:6941`.
 * - `Row / Detail header` (`2019:2819`): padding 40/32 (40/20 at 390), gap 24: "← All experience" (Mono/Small
 *   `muted-foreground`), the Title block (56px logo, H1 role and `Company  ·  Location` Body/Default, gap 6; the
 *   mono dates badge `secondary`, radius full, padding 4/10; from 768 one row with gap 16, at 390 a column with gap
 *   14 and Heading/H2), the summary (Body/Large), every skill as a mono badge (`secondary`, radius sm, padding 3/8).
 * - `Divider / Hatch`, then `Row / Detail body` (`2019:2848`): padding 40/32/48, gap 32: the details (`article`
 *   rich text, RTE-010), the Gallery island, and the Next role card (1px `border`, radius lg, padding 18/20:
 *   "NEXT ROLE" eyebrow, H3 role, `Company  ·  period`, ghost "Next →" button).
 */
export function ExperienceDetail({ role, next }: ExperienceDetailProps) {
  const location = role.location ? `${role.company}  ·  ${role.location}` : role.company;
  return (
    <article data-slot="experience-detail" aria-labelledby="experience-detail-title">
      <PageRow
        slot="detail-header"
        className="flex flex-col items-start gap-space-6 px-space-5 py-space-10 md:px-space-8"
      >
        <Link
          href="/experience"
          data-slot="detail-back"
          className="text-mono-small text-muted-foreground outline-none hover:text-foreground focus-visible:rounded-xs focus-visible:ring-focus"
        >
          ← All experience
        </Link>
        <div
          data-slot="detail-title-block"
          className="flex w-full flex-col items-start gap-space-3-5 md:flex-row md:items-center md:gap-space-4"
        >
          <OrgLogo
            name={role.company}
            logoUrl={role.logo?.url ?? null}
            size={56}
            slot="detail-logo"
          />
          <div
            data-slot="detail-heading"
            className="flex w-full min-w-0 flex-col gap-space-1-5 md:flex-1"
          >
            <h1
              id="experience-detail-title"
              data-slot="detail-title"
              className="text-heading-h2 text-foreground md:text-heading-h1"
            >
              <RevealWords delay={0.1}>{role.role}</RevealWords>
            </h1>
            <p
              data-slot="detail-company"
              className="text-body-default whitespace-pre-wrap text-muted-foreground"
            >
              {location}
            </p>
          </div>
          <p
            data-slot="detail-dates"
            // Figma 390 (`65:4483`) hugs the title block at 174 although its badge sits at 150 + 26: the badge is pulled
            // up 2px there so the rows below land where the frame puts them.
            className="shrink-0 rounded-full border border-border bg-secondary px-space-2-5 py-space-1 text-mono-small whitespace-nowrap text-foreground max-md:-mt-0.5"
          >
            <PresentText text={formatPeriod(role.startMonth, role.endMonth, role.isCurrent)} />
          </p>
        </div>
        <p data-slot="detail-summary" className="text-body-large w-full text-foreground">
          {role.summary}
        </p>
        {role.skills.length > 0 ? (
          <ul
            data-slot="detail-tags"
            aria-label="Skills"
            className="flex w-full flex-wrap gap-space-1-5"
          >
            {role.skills.map((skill) => (
              <li
                key={skill}
                data-slot="detail-tag"
                className="flex rounded-sm border border-border bg-secondary px-space-2 py-[3px] text-mono-small text-foreground"
              >
                {skill}
              </li>
            ))}
          </ul>
        ) : null}
      </PageRow>
      <HatchRow slot="detail-divider" />
      <PageRow
        slot="detail-body"
        className="flex flex-col items-start gap-space-8 px-space-5 pt-space-10 pb-space-12 md:px-space-8"
      >
        {isEmptyRichText(role.details) ? null : (
          <div data-slot="detail-details" className="w-full">
            <RichTextContent doc={role.details} variant="detail" mediaBaseUrl={role.mediaBaseUrl} />
          </div>
        )}
        {role.gallery.length > 0 ? (
          // nuqs reads the URL in the browser: the static shell renders the fallback and the island hydrates.
          <Suspense fallback={null}>
            <DetailGallery
              photos={role.gallery.map(({ url, width, height, caption }) => ({
                url,
                width,
                height,
                caption,
              }))}
              label={role.role}
              chip={galleryChip(role.gallery[0]?.caption, formatMonth(role.startMonth))}
              meta={`${formatMonth(role.startMonth)}  ·  ${role.company}`}
            />
          </Suspense>
        ) : null}
        {next ? (
          <nav
            data-slot="detail-next"
            aria-label="Next role"
            className="flex w-full items-center justify-between gap-space-4 rounded-lg border border-border px-space-5 py-[18px]"
          >
            <div className="flex min-w-0 flex-col gap-space-1">
              <p className="text-mono-eyebrow text-muted-foreground">NEXT ROLE</p>
              <p data-slot="detail-next-role" className="text-heading-h3 text-foreground">
                {next.role.role}
              </p>
              <p className="text-body-small whitespace-pre-wrap text-muted-foreground">
                {next.sub}
              </p>
            </div>
            <Button asChild variant="ghost" className="shrink-0">
              <Link
                href={`/experience/${next.role.slug}`}
                prefetch={false}
                data-slot="detail-next-link"
                aria-label={`Next role: ${next.role.role} at ${next.role.company}`}
              >
                <span>Next</span>
                <Icon name="arrow-right-02" size={16} />
              </Link>
            </Button>
          </nav>
        ) : null}
      </PageRow>
    </article>
  );
}
