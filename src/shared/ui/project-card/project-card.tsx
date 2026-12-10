// client: hover and focus motion (motion variants) on the card
"use client";

import { motion, useMotionValue, useSpring } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useId } from "react";
import type { ImageSource } from "@/shared/lib/image-source";
import { projectPatternSrc } from "@/shared/lib/project-patterns";
import { GALLERY_PHOTO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { Icon } from "@/shared/ui/icon/icon";
import { R2Image } from "@/shared/ui/r2-image";
import { StackPills } from "./stack-pills";

type ProjectCardProps = {
  title: string;
  description: string;
  /** The first three that fit one row are shown, the rest collapse into a "+N" count (StackPills). */
  tags: string[];
  /** The screenshot inside the media panel; without it the neutral dashed panel stays (Figma 58:331). */
  image?: ImageSource;
  /** Hover background pattern slug from `/design-system/project-patterns/<slug>.svg`; defaults to `/design-system/project-wave.jpg`. */
  pattern?: string | null;
  /** Dimmed: only the media panel fades to 45%. The grid decides when (PRJ-063). */
  dimmed?: boolean;
  /** Shows the Hover state without a pointer over the card (keyboard focus inside it, PRJ-063). */
  active?: boolean;
  /** Mono eyebrow above the title, e.g. "FRONTEND LEAD · 2025". */
  meta?: string;
  /** The green impact pill, e.g. "B2C + B2B platforms". */
  impact?: string;
  /** Makes the whole card a link (through the title, stretched over the card). */
  href?: string;
  /** The open arrow; a public card that links nowhere has none (OD-141). Default: shown, as drawn. */
  arrow?: boolean;
  /** The link leaves the site: new tab, `rel="noopener noreferrer"` and an external-link label (PRJ-062). */
  external?: boolean;
  /** The title's heading level: 3 under a section heading, 2 directly under the page H1. */
  headingLevel?: 2 | 3;
};

/*
 * Figma Project Card 32:115 (408 wide): bg card, 1px border, radius xl, padding 8/8/16, gap 14.
 * Media 248 high (radius lg, bg muted) with the project name, a screenshot card and, on hover, a static
 * wave picture (a raster fill in Figma, /design-system/project-wave.jpg; the animated cover backgrounds
 * belong to the COV feature). Hover (CSS, or `active`): ring border, shadow, wave, centred label, lowered
 * screenshot (top 80 instead of 68), filled arrow. 248px, 196px, 36px, 28/26px offsets are Figma
 * literals (docs/figma-issues.md). The heading style H5 (14 SemiBold, -1%) is not a project text style.
 * The summary keeps two lines with an ellipsis (`2019:1970`, Body/Small on a 22px line).
 */
const CARD_SPRING = { type: "spring", stiffness: 110, damping: 20, mass: 0.9 } as const;
const cardVariants = { rest: { y: 0 }, hover: { y: -4 } };
const waveVariants = { rest: { opacity: 0 }, hover: { opacity: 1 } };
const screenshotVariants = { rest: { y: 0 }, hover: { y: 12 } };
const arrowVariants = { rest: { x: 0, y: 0 }, hover: { x: 3, y: -3 } };
const mediaTitleVariants = {
  rest: { left: "20px", x: "0%" },
  hover: { left: "50%", x: "-50%" },
};

export function ProjectCard({
  title,
  description,
  tags,
  image,
  pattern,
  dimmed = false,
  active = false,
  meta,
  impact,
  href,
  external = false,
  arrow = true,
  headingLevel = 3,
}: ProjectCardProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  // A few degrees of tilt toward the pointer (mouse only); springs back on leave.
  const tiltX = useMotionValue(0);
  const tiltY = useMotionValue(0);
  const rotateX = useSpring(tiltX, { stiffness: 120, damping: 20 });
  const rotateY = useSpring(tiltY, { stiffness: 120, damping: 20 });
  const hintId = useId();
  const waveSrc = projectPatternSrc(pattern) ?? "/design-system/project-wave.jpg";
  const waveIsSvg = waveSrc.endsWith(".svg");
  const titleClasses = "text-heading-h3 min-w-0 flex-1 truncate text-foreground";
  const linkClasses = "outline-none after:absolute after:inset-0 after:content-['']";
  return (
    <motion.article
      data-slot="project-card"
      data-active={active || undefined}
      initial="rest"
      animate={active ? "hover" : "rest"}
      whileHover="hover"
      whileTap={{ scale: 0.99 }}
      variants={cardVariants}
      transition={CARD_SPRING}
      style={{ rotateX, rotateY, transformPerspective: 900 }}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse") return;
        const box = event.currentTarget.getBoundingClientRect();
        tiltY.set(((event.clientX - box.left) / box.width - 0.5) * 6);
        tiltX.set(-((event.clientY - box.top) / box.height - 0.5) * 6);
      }}
      onPointerLeave={() => {
        tiltX.set(0);
        tiltY.set(0);
      }}
      className="group/card relative flex w-full flex-col gap-space-3-5 rounded-xl border border-border bg-card px-space-2 pt-space-2 pb-space-4 transition-[border-color,box-shadow] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-ring hover:shadow-md has-[a:focus-visible]:ring-focus data-active:border-ring data-active:shadow-md"
    >
      <div
        data-slot="media"
        className={
          "relative h-[248px] shrink-0 overflow-hidden rounded-lg bg-muted motion-safe:transition-opacity" +
          (dimmed ? " opacity-45" : "")
        }
      >
        <motion.div
          variants={waveVariants}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="pointer-events-none absolute inset-0 [@media(hover:none)]:hidden"
        >
          <Image
            data-slot="wave"
            src={waveSrc}
            alt=""
            sizes="390px"
            width={waveIsSvg ? 1200 : 1264}
            height={waveIsSvg ? 800 : 848}
            loading="eager"
            unoptimized={waveIsSvg}
            className="size-full rounded-lg object-cover"
          />
        </motion.div>
        <motion.p
          data-slot="media-title"
          aria-hidden="true"
          variants={mediaTitleVariants}
          transition={CARD_SPRING}
          className="absolute top-[18px] max-w-[calc(100%-38px)] truncate font-display text-[14px] leading-[normal] font-semibold tracking-[-0.14px] whitespace-nowrap text-foreground"
          style={{ fontVariationSettings: '"opsz" 14, "wdth" 100' }}
        >
          {title}
        </motion.p>
        <motion.div
          data-slot="screenshot"
          variants={screenshotVariants}
          transition={CARD_SPRING}
          className={
            "absolute top-[68px] right-[26px] left-[28px] flex h-[196px] flex-col overflow-hidden rounded-lg border shadow-md " +
            (image ? "border-border bg-card" : "border-dashed border-border bg-background")
          }
        >
          {image ? (
            <>
              <div
                data-slot="browser-bar"
                aria-hidden="true"
                className="flex h-[22px] shrink-0 items-center gap-1.5 border-b border-border/70 bg-muted/80 px-2.5"
              >
                <span className="flex items-center gap-1">
                  <span className="size-[6px] rounded-full bg-[#FF5F56]" />
                  <span className="size-[6px] rounded-full bg-[#FFBD2E]" />
                  <span className="size-[6px] rounded-full bg-[#27C93F]" />
                </span>
                <span className="mx-auto flex h-3.5 w-28 items-center justify-center rounded-full border border-border/60 bg-background/80 px-2">
                  <span className="h-1 w-10 rounded-full bg-muted-foreground/25" />
                </span>
                <span className="w-[26px] shrink-0" />
              </div>
              <div className="min-h-0 flex-1 overflow-hidden">
                {image.src.startsWith("/") ? (
                  <Image
                    src={image.src}
                    width={image.width}
                    height={image.height}
                    alt={image.alt}
                    sizes="336px"
                    className="size-full object-cover object-top"
                  />
                ) : (
                  // Uploaded covers carry the gallery variants (-w480/-w960/-w1600, PRJ-011): the R2 loader picks one;
                  // cropped top aligned (OD-147).
                  <R2Image
                    src={image.src}
                    widths={GALLERY_PHOTO_WIDTHS}
                    width={image.width}
                    height={image.height}
                    alt={image.alt}
                    sizes="336px"
                    className="size-full object-cover object-top"
                  />
                )}
              </div>
            </>
          ) : null}
        </motion.div>
      </div>
      <div className="flex flex-col gap-space-2-5 overflow-hidden px-space-2-5">
        {meta ? (
          <p data-slot="project-card-meta" className="text-mono-xsmall text-muted-foreground">
            {meta}
          </p>
        ) : null}
        <div className="flex min-h-9 items-center justify-between overflow-hidden">
          <Heading data-slot="project-card-title" className={titleClasses}>
            {href && external ? (
              // The new-tab hint is the link's description, so heading navigation reads only the name.
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-describedby={hintId}
                className={linkClasses}
              >
                {title}
              </a>
            ) : href ? (
              <Link href={href} prefetch={false} className={linkClasses}>
                {title}
              </Link>
            ) : (
              title
            )}
          </Heading>
          {href && external ? (
            <span id={hintId} hidden>
              Live site, opens in a new tab
            </span>
          ) : null}
          {arrow ? (
            <span
              data-slot="open"
              aria-hidden="true"
              className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-background transition-[background-color,border-color,color] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/card:border-primary group-hover/card:bg-primary group-hover/card:text-primary-foreground group-data-active/card:border-primary group-data-active/card:bg-primary group-data-active/card:text-primary-foreground"
            >
              <motion.span
                variants={arrowVariants}
                transition={CARD_SPRING}
                className="flex"
              >
                <Icon name="arrow-up-right-01" size={18} />
              </motion.span>
            </span>
          ) : null}
        </div>
        <p
          data-slot="project-card-summary"
          className="text-body-small line-clamp-2 text-muted-foreground"
        >
          {description}
        </p>
        {impact ? (
          <div
            data-slot="impact"
            className="flex max-w-full items-center gap-[6px] self-start overflow-hidden rounded-full bg-brand-subtle py-[3px] pr-space-2-5 pl-space-2"
          >
            <span
              data-slot="dot"
              className="size-[6px] shrink-0 rounded-full bg-accent-500"
              aria-hidden="true"
            />
            <span className="text-label-small truncate whitespace-nowrap text-brand-foreground">
              {impact}
            </span>
          </div>
        ) : null}
        <StackPills tags={tags} />
      </div>
    </motion.article>
  );
}
