import Image from "next/image";
import type { ImageSource } from "@/shared/lib/image-source";
import { Icon } from "@/shared/ui/icon/icon";

type ProjectCardProps = {
  title: string;
  description: string;
  /** The first three are shown, the rest collapse into a "+N" count. */
  tags: string[];
  /** The screenshot inside the media panel; without it the neutral dashed panel stays (Figma 58:331). */
  image?: ImageSource;
  /** Dimmed: only the media panel fades to 45%. The grid decides when (home page phase). */
  dimmed?: boolean;
  /** Mono eyebrow above the title, e.g. "FRONTEND LEAD · 2025". */
  meta?: string;
  /** The green impact pill, e.g. "B2C + B2B platforms". */
  impact?: string;
  /** Makes the whole card a link (through the title, stretched over the card). */
  href?: string;
};

const MAX_TAGS = 3;

/*
 * Figma Project Card 32:115 (408 wide): bg card, 1px border, radius xl, padding 8/8/16, gap 14.
 * Media 248 high (radius lg, bg muted) with the project name, a screenshot card and, on hover, a static
 * wave picture (a raster fill in Figma, /design-system/project-wave.jpg; the animated cover backgrounds
 * belong to the COV feature). Hover (CSS only): ring border, shadow, wave, centred label, lowered
 * screenshot (top 80 instead of 68), filled arrow. 248px, 196px, 36px, 28/26px offsets are Figma
 * literals (docs/figma-issues.md). The heading style H5 (14 SemiBold, -1%) is not a project text style.
 */
export function ProjectCard({
  title,
  description,
  tags,
  image,
  dimmed = false,
  meta,
  impact,
  href,
}: ProjectCardProps) {
  const visible = tags.slice(0, MAX_TAGS);
  const rest = tags.slice(MAX_TAGS);
  const titleClasses = "text-heading-h3 min-w-0 flex-1 truncate text-foreground";
  return (
    <article className="group/card relative flex w-full flex-col gap-space-3-5 rounded-xl border border-border bg-card px-space-2 pt-space-2 pb-space-4 hover:border-ring hover:shadow-md has-[a:focus-visible]:ring-focus">
      <div
        data-slot="media"
        className={
          "relative h-[248px] shrink-0 overflow-hidden rounded-lg bg-muted" +
          (dimmed ? " opacity-45" : "")
        }
      >
        <Image
          data-slot="wave"
          src="/design-system/project-wave.jpg"
          alt=""
          sizes="390px"
          width={1264}
          height={848}
          className="pointer-events-none absolute inset-0 size-full rounded-lg object-cover opacity-0 [@media(hover:none)]:hidden group-hover/card:opacity-100"
        />
        <p
          data-slot="media-title"
          aria-hidden="true"
          className="absolute top-[18px] right-[18px] left-[20px] truncate font-display text-[14px] leading-[normal] font-semibold tracking-[-0.14px] whitespace-nowrap text-foreground group-hover/card:text-center"
          style={{ fontVariationSettings: '"opsz" 14, "wdth" 100' }}
        >
          {title}
        </p>
        <div
          data-slot="screenshot"
          className={
            "absolute top-[68px] right-[26px] left-[28px] h-[196px] overflow-hidden rounded-md border shadow-md group-hover/card:top-[80px] " +
            (image ? "border-border" : "border-dashed border-border bg-background")
          }
        >
          {image ? (
            <Image
              src={image.src}
              width={image.width}
              height={image.height}
              alt={image.alt}
              sizes="336px"
              className="size-full rounded-md object-cover"
            />
          ) : null}
        </div>
      </div>
      <div className="flex flex-col gap-space-2-5 overflow-hidden px-space-2-5">
        {meta ? <p className="text-mono-xsmall text-muted-foreground">{meta}</p> : null}
        <div className="flex items-center justify-between overflow-hidden">
          <h3 className={titleClasses}>
            {href ? (
              <a
                href={href}
                className="outline-none after:absolute after:inset-0 after:content-['']"
              >
                {title}
              </a>
            ) : (
              title
            )}
          </h3>
          <span
            data-slot="open"
            aria-hidden="true"
            className="flex size-9 shrink-0 items-center justify-center rounded-full border border-border bg-background group-hover/card:bg-primary group-hover/card:text-primary-foreground"
          >
            <Icon name="arrow-up-right-01" size={18} />
          </span>
        </div>
        <p className="text-body-small overflow-hidden text-ellipsis text-muted-foreground">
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
        <ul className="flex flex-wrap content-start items-start gap-space-1-5 overflow-hidden">
          {visible.map((tag, i) => (
            <li
              key={`${tag}-${i}`}
              className="text-label-xsmall leading-4 rounded-full border border-border bg-background px-space-2-5 py-space-1 whitespace-nowrap text-foreground"
            >
              {tag}
            </li>
          ))}
          {rest.length > 0 ? (
            <li className="text-label-xsmall leading-4 rounded-full border border-border bg-background px-space-2-5 py-space-1 whitespace-nowrap text-muted-foreground">
              +{rest.length}
              {rest.map((tag, i) => (
                <span key={`${tag}-${i}`} className="sr-only">
                  {`, ${tag}`}
                </span>
              ))}
            </li>
          ) : null}
        </ul>
      </div>
    </article>
  );
}
