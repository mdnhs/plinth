// client: hover and focus motion (motion variants) for the thumbnail and arrow
"use client";

import { motion } from "motion/react";
import Link from "next/link";
import type { ImageSource } from "@/shared/lib/image-source";
import { GALLERY_PHOTO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { Icon } from "@/shared/ui/icon/icon";
import { R2Image } from "@/shared/ui/r2-image";

const MotionLink = motion.create(Link);
const ROW_SPRING = { type: "spring", stiffness: 110, damping: 20, mass: 0.9 } as const;
const thumbnailVariants = {
  rest: { opacity: 0, rotate: 0, x: 0, y: 0 },
  hover: { opacity: 1, rotate: 3, x: -3.79, y: 5.85 },
};
const arrowVariants = { rest: { x: 0, y: 0 }, hover: { x: 3, y: -3 } };

type BlogPostRowProps = {
  title: string;
  date: string;
  readTime: string;
  href: string;
  /** One-line excerpt under the title. */
  excerpt?: string;
  /** Cover image lifted on hover (Figma 146:8706); hidden on touch devices. */
  thumbnail?: ImageSource;
  /**
   * `stacked`: the 390 row (`65:2238`, 350x161): the same parts, title and excerpt wrap to two lines each and
   * then end with an ellipsis; the arrow stays centred on the right; no hover thumbnail (none fits). Default:
   * one line each (830 / 704). `responsive`: `stacked` below 768 and `default` from 768 (the public pages, whose
   * server render does not know the viewport).
   */
  variant?: "default" | "stacked" | "responsive";
  /** The title's heading level in the page outline (BLG-086); default 3. */
  headingLevel?: 2 | 3;
};

/*
 * Figma Blog Post Row 60:377 (830 wide): one link, bottom border, padding 20 (Hover: 12 horizontally, bg
 * muted), gap 24. Stack gap 6: meta (Mono/Small muted), title (Heading/H3, one line, underlined on hover),
 * excerpt (Body/Small muted, one line); a 20px arrow; the 208x139 thumbnail (radius xl, Shadow/lg) sits
 * 64px from the right edge at rest; on hover it is rotated 3deg and moved to the Figma offsets (centre 6.35px
 * below the row centre, 67.79px from the right: 60.5 + the rotated box's 3.5px overhang plus Figma's 64.29). Hover reserves 228px at the right of the stack.
 * Plain class strings, not cn (tailwind-merge drops text style utilities next to colours).
 */
export function BlogPostRow({
  title,
  date,
  readTime,
  href,
  excerpt,
  thumbnail,
  variant = "default",
  headingLevel = 3,
}: BlogPostRowProps) {
  const Heading = headingLevel === 2 ? "h2" : "h3";
  // The 390 row draws no hover preview room (350 wide): no thumbnail, no reserved padding.
  const preview = variant === "stacked" ? undefined : thumbnail;
  const clamp =
    variant === "stacked"
      ? "line-clamp-2 break-words"
      : variant === "responsive"
        ? "max-md:line-clamp-2 max-md:break-words md:truncate"
        : "truncate";
  // `responsive` reserves the preview room and shows the thumbnail only from 768.
  const reserve =
    variant === "responsive"
      ? " md:group-hover/row:pr-[228px] md:group-focus-visible/row:pr-[228px]"
      : " group-hover/row:pr-[228px] group-focus-visible/row:pr-[228px]";
  return (
    <MotionLink
      href={href}
      initial="rest"
      whileHover="hover"
      whileFocus="hover"
      data-variant={variant === "default" ? undefined : variant}
      className={
        "group/row relative flex w-full items-center gap-space-6 border-b border-border py-space-5 outline-none transition-[background-color,padding] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:bg-muted hover:px-space-3 focus-visible:bg-muted focus-visible:px-space-3 focus-visible:ring-focus"
      }
    >
      <div
        className={
          "flex min-w-0 flex-1 flex-col gap-space-1-5 overflow-hidden transition-[padding] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)]" + (preview ? reserve : "")
        }
      >
        {/* The title comes first in the source, so the link's name starts with it (BLG-062, WCAG 2.5.3: the name is
            the visible text); the meta line is drawn above it with `order-first`. */}
        <Heading
          className={`text-heading-h3 min-w-full ${clamp} text-foreground group-hover/row:underline group-focus-visible/row:underline`}
        >
          {title}
        </Heading>
        <p className="order-first text-mono-small whitespace-pre text-muted-foreground">
          {`${date}  ·  ${readTime}`}
        </p>
        {excerpt ? (
          <p className={`text-body-small min-w-full ${clamp} text-muted-foreground`}>{excerpt}</p>
        ) : null}
      </div>
      <motion.span
        variants={arrowVariants}
        transition={ROW_SPRING}
        className="flex text-muted-foreground transition-colors duration-300 group-hover/row:text-foreground group-focus-visible/row:text-foreground"
      >
        <Icon name="arrow-up-right-01" size={20} />
      </motion.span>
      {preview ? (
        <motion.div
          data-slot="thumbnail"
          aria-hidden="true"
          variants={thumbnailVariants}
          transition={ROW_SPRING}
          className={`pointer-events-none absolute top-[calc(50%+0.5px)] right-[64px] h-[139px] w-[208px] -translate-y-1/2 rounded-xl border border-border shadow-lg [@media(hover:none)]:hidden${variant === "responsive" ? " max-md:hidden" : ""}`}
        >
          {/* The R2 variant loader: a `-w480` cover URL stays a bucket variant (no remotePatterns needed). */}
          <R2Image
            src={preview.src}
            widths={GALLERY_PHOTO_WIDTHS}
            width={preview.width}
            height={preview.height}
            alt=""
            sizes="208px"
            className="size-full rounded-xl object-cover"
          />
        </motion.div>
      ) : null}
    </MotionLink>
  );
}
