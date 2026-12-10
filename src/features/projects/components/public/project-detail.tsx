import Link from "next/link";
import { RevealWords } from "@/shared/ui/reveal-words";
import { Suspense } from "react";
import { GALLERY_PHOTO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { isEmptyRichText } from "@/shared/lib/rich-text/normalize";
import { Button } from "@/shared/ui/button";
import { DetailGallery } from "@/shared/ui/gallery";
import { Icon } from "@/shared/ui/icon/icon";
import { HatchRow, PageRow } from "@/shared/ui/page-row";
import { R2Image } from "@/shared/ui/r2-image";
import { RichTextContent } from "@/shared/ui/rich-text-content";
import { safeHttpUrl } from "../../lib/format";
import type { PublicProject } from "../../schemas/project";
import { NextProjectCard } from "./next-project-card";
import { ProjectMeta } from "./project-meta";

export type ProjectDetailProps = { project: PublicProject; next: PublicProject | null };

/**
 * `/projects/[slug]` (PRJ-066): Figma 1440 `2062:6242`, 1920 `62:873`, 768 `73:1006`, 390 `2062:6942`.
 * - `Row / Detail header` (`2019:2991`): padding 40/32/32 (40/20/32 at 390), gap 20: "← All projects" (Mono/Small
 *   `muted-foreground`), the H1 name (Heading/H2 at 390), the summary (Body/Large `foreground-secondary`), the meta
 *   row and the actions (gap 8): Visit site (primary), Source code (outline, github icon, OD-142) and Next project
 *   (outline), each only when it has a target (OD-148).
 * - `Row / Hero image` (`2019:3009`): padding 0/32/40, the cover (`-w1600`, priority) 470 high (380 at 768, 220 at
 *   390), 1px `border`, radius xl, cropped top aligned (OD-147).
 * - `Divider / Hatch`, then `Row / Detail body` (`2019:3014`): padding 40/32/48, gap 32: the details (rich text),
 *   the shared Gallery (cover chip OD-154, lightbox line `<Year> · <Name>`, OD-150) and the Next project card.
 */
export function ProjectDetail({ project, next }: ProjectDetailProps) {
  // Render-time scheme guard (http/https only) on top of the write-time validation.
  const liveUrl = safeHttpUrl(project.liveUrl);
  const repoUrl = safeHttpUrl(project.repoUrl);
  const cover = project.cover;
  const hero =
    cover?.variants.find((v) => v.width === 1600) ??
    (cover ? { url: cover.url, width: 1600, height: 1067 } : null);
  return (
    <article data-slot="project-detail" aria-labelledby="project-detail-title">
      <PageRow
        slot="detail-header"
        className="flex flex-col items-start gap-space-5 px-space-5 pt-space-10 pb-space-8 md:px-space-8"
      >
        <Link
          href="/projects"
          data-slot="detail-back"
          className="text-mono-small text-muted-foreground outline-none hover:text-foreground focus-visible:rounded-xs focus-visible:ring-focus"
        >
          ← All projects
        </Link>
        <h1
          id="project-detail-title"
          data-slot="detail-title"
          className="text-heading-h2 w-full text-foreground md:text-heading-h1"
        >
          <RevealWords delay={0.1}>{project.name}</RevealWords>
        </h1>
        <p data-slot="detail-summary" className="text-body-large w-full text-foreground-secondary">
          {project.summary}
        </p>
        <ProjectMeta project={project} />
        {liveUrl || repoUrl || next ? (
          <div data-slot="detail-actions" className="flex flex-wrap items-start gap-space-2">
            {liveUrl ? (
              <Button asChild variant="primary">
                <a
                  href={liveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-slot="detail-visit"
                >
                  <span>Visit site</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                  <Icon name="arrow-right-02" size={16} />
                </a>
              </Button>
            ) : null}
            {repoUrl ? (
              <Button asChild variant="outline">
                <a
                  href={repoUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-slot="detail-source"
                >
                  <Icon name="github" size={16} />
                  <span>Source code</span>
                  <span className="sr-only"> (opens in a new tab)</span>
                </a>
              </Button>
            ) : null}
            {next ? (
              <Button asChild variant="outline">
                <Link
                  href={`/projects/${next.slug}`}
                  prefetch={false}
                  data-slot="detail-next-project"
                  aria-label={`Next project: ${next.name}`}
                >
                  <span>Next project</span>
                  <Icon name="arrow-right-02" size={16} />
                </Link>
              </Button>
            ) : null}
          </div>
        ) : null}
      </PageRow>
      {hero ? (
        <PageRow slot="detail-hero" className="px-space-5 pb-space-10 md:px-space-8">
          <div
            data-slot="detail-hero-image"
            className="relative h-[220px] w-full overflow-hidden rounded-xl border border-border bg-muted md:h-[380px] lg:h-[470px]"
          >
            <R2Image
              src={hero.url}
              widths={GALLERY_PHOTO_WIDTHS}
              width={hero.width}
              height={hero.height}
              alt=""
              sizes="(min-width: 1024px) 830px, 100vw"
              priority
              className="size-full object-cover object-top"
            />
          </div>
        </PageRow>
      ) : null}
      <HatchRow slot="detail-divider" />
      <PageRow
        slot="detail-body"
        className="flex flex-col items-start gap-space-8 px-space-5 pt-space-10 pb-space-12 md:px-space-8"
      >
        {isEmptyRichText(project.details) ? null : (
          <div data-slot="detail-details" className="w-full">
            <RichTextContent
              doc={project.details}
              variant="detail"
              mediaBaseUrl={project.mediaBaseUrl}
            />
          </div>
        )}
        {project.gallery.length > 0 ? (
          // nuqs reads the URL in the browser: the static shell renders the fallback and the island hydrates.
          <Suspense fallback={null}>
            <DetailGallery
              photos={project.gallery.map(({ url, width, height, caption }) => ({
                url,
                width,
                height,
                caption,
              }))}
              label={project.name}
              // `2019:3028` draws the cover tile chip as the first caption in capitals (OD-154); none without one.
              chip={project.gallery[0]?.caption ? project.gallery[0].caption.toUpperCase() : null}
              meta={`${project.year}  ·  ${project.name}`}
            />
          </Suspense>
        ) : null}
        {next ? <NextProjectCard next={next} /> : null}
      </PageRow>
    </article>
  );
}
