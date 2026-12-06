// client: the tiles open the lightbox through the ?photo= URL state (nuqs) and the 390 carousel tracks its position.
"use client";

import { parseAsString, useQueryState } from "nuqs";
import { useRef, useState } from "react";
import { GALLERY_PHOTO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { R2Image } from "@/shared/ui/r2-image";
import { galleryTiles, parsePhotoParam } from "./gallery-tiles";
import { Lightbox, type GalleryPhoto } from "./lightbox";

export type DetailGalleryProps = {
  photos: GalleryPhoto[];
  /** What the gallery belongs to (a role, a project): the lightbox title and the name of an uncaptioned tile. */
  label: string;
  /** The cover tile's chip, already in its final case (Experience: `CAPTION · MON YYYY`, OD-105); null for none. */
  chip: string | null;
  /** The lightbox line under the caption (Experience: `Mon YYYY  ·  Company`). */
  meta: string;
};

const tileClass =
  "relative block w-full cursor-pointer overflow-hidden rounded-lg border border-border bg-muted outline-none focus-visible:ring-focus";

/**
 * Detail page Gallery (EXP-065, EXP-066): Figma 1440 `2019:2853`, 768 `148:270`, 390 `148:288`. Header: "Gallery"
 * (Heading/H3) and "N photos" (Body/Small `muted-foreground`; "1 / N" on the 390 carousel). From 768: a row of two
 * 3:2 large tiles and a row of up to four 3:2 small tiles (gap 12, rows 14 apart), radius lg, 1px `border`; the
 * first tile carries the caption chip (Mono/Eyebrow on `background`, radius full, 11px from the corner); with more
 * than six photos the last small tile is the `foreground` "+N VIEW ALL" overlay (OD-105). Below 768: the scroll-snap
 * carousel of 280x187 tiles (gap 10) and up to six dots (active 18x6 `foreground`, others 6x6 `border-strong`).
 * A tile opens the lightbox: the first open pushes one history entry, browsing replaces it, Back closes.
 */
export function DetailGallery({ photos, label, chip, meta }: DetailGalleryProps) {
  const [param, setParam] = useQueryState("photo", parseAsString);
  const pushed = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const [slide, setSlide] = useState(0);
  const count = photos.length;
  const index = parsePhotoParam(param, count);
  const tiles = galleryTiles(count);

  const openAt = (i: number, from?: HTMLElement) => {
    opener.current = from ?? null;
    pushed.current = true;
    void setParam(String(i + 1), { history: "push" });
  };
  const browse = (i: number) => void setParam(String(i + 1), { history: "replace" });
  const close = () => {
    if (pushed.current) {
      pushed.current = false;
      window.history.back();
    } else void setParam(null, { history: "replace" });
  };

  // The accessible name starts with the text the tile shows (the cover chip), then says what the button does.
  const tileName = (i: number) => {
    const what = `photo ${i + 1} of ${count}`;
    if (i === 0 && chip) return `${chip}, open ${what}`;
    return `Open ${what}, ${photos[i]!.caption || label}`;
  };
  const image = (i: number, sizes: string, priority = false, alt = photos[i]!.caption) => (
    <R2Image
      src={photos[i]!.url}
      widths={GALLERY_PHOTO_WIDTHS}
      width={photos[i]!.width}
      height={photos[i]!.height}
      alt={alt}
      sizes={sizes}
      priority={priority}
      className="size-full object-cover"
    />
  );
  const dotStart = Math.max(0, Math.min(slide - 2, count - 6));
  const dots = Array.from({ length: Math.min(6, count) }, (_, k) => dotStart + k);

  return (
    <section
      data-slot="detail-gallery"
      aria-labelledby="detail-gallery-title"
      className="flex w-full flex-col gap-[14px]"
    >
      <div className="flex w-full items-center justify-between whitespace-nowrap">
        <h2 id="detail-gallery-title" className="text-heading-h3 text-foreground">
          Gallery
        </h2>
        <p data-slot="detail-gallery-count" className="text-body-small text-muted-foreground">
          <span className="max-md:hidden">
            {count} {count === 1 ? "photo" : "photos"}
          </span>
          {/* The carousel position, announced as it changes (the "N photos" line is hidden below 768). */}
          <span className="md:hidden" aria-live="polite">
            <span className="sr-only">Photo </span>
            {slide + 1} / {count}
          </span>
        </p>
      </div>

      <div data-slot="detail-gallery-grid" className="hidden w-full flex-col gap-[14px] md:flex">
        <div className="flex w-full gap-space-3">
          {tiles.large.map((i) => (
            <button
              key={i}
              type="button"
              data-slot="detail-gallery-tile"
              aria-label={tileName(i)}
              onClick={(event) => openAt(i, event.currentTarget)}
              className={`${tileClass} aspect-[3/2] flex-1`}
            >
              {/* The cover tile's name starts with its chip; a chip that repeats the caption (a project, OD-154)
                  must not be read twice, so that image gets an empty alt. */}
              {image(
                i,
                "(min-width: 1024px) 415px, 50vw",
                i === 0,
                i === 0 && chip ? "" : photos[i]!.caption,
              )}
              {i === 0 && chip ? (
                <span
                  data-slot="detail-gallery-chip"
                  className="absolute bottom-[11px] left-[11px] rounded-full bg-background px-[10px] py-[5px] text-mono-eyebrow whitespace-nowrap text-foreground"
                >
                  {chip}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        {tiles.small.length > 0 ? (
          <div className="grid w-full grid-cols-4 gap-space-3">
            {tiles.small.map((i, k) => {
              const more = tiles.more && k === tiles.small.length - 1 ? tiles.more : null;
              return (
                <button
                  key={i}
                  type="button"
                  data-slot={more ? "detail-gallery-more" : "detail-gallery-tile"}
                  aria-label={more ? undefined : tileName(i)}
                  onClick={(event) => openAt(more ? more.open : i, event.currentTarget)}
                  className={`${tileClass} aspect-[3/2]`}
                >
                  {image(i, "200px", false, more ? "" : photos[i]!.caption)}
                  {more ? (
                    <span className="absolute -inset-px flex flex-col items-center justify-center gap-0.5 bg-foreground whitespace-nowrap text-background">
                      <span className="text-heading-h3">+{more.count}</span>
                      <span className="text-mono-eyebrow opacity-85">VIEW ALL</span>
                      <span className="sr-only">{`, open all ${count} photos`}</span>
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        ) : null}
      </div>

      <div className="flex w-full flex-col items-center gap-[14px] md:hidden">
        <ul
          data-slot="detail-gallery-carousel"
          aria-label="Photos"
          onScroll={(event) => {
            const el = event.currentTarget;
            setSlide(Math.min(count - 1, Math.round(el.scrollLeft / 290)));
          }}
          className="flex w-full snap-x snap-mandatory gap-[10px] overflow-x-auto scroll-smooth motion-reduce:scroll-auto [scrollbar-width:none]"
        >
          {photos.map((photo, i) => (
            <li key={photo.url + i} className="shrink-0 snap-start">
              <button
                type="button"
                data-slot="detail-gallery-slide"
                aria-label={tileName(i)}
                onClick={(event) => openAt(i, event.currentTarget)}
                className={`${tileClass} h-[187px] w-[280px]`}
              >
                {/* Same alt rule as the cover tile above: the slide's name already starts with the chip. */}
                {image(i, "280px", i === 0, i === 0 && chip ? "" : photo.caption)}
              </button>
            </li>
          ))}
        </ul>
        {count > 1 ? (
          <div
            data-slot="detail-gallery-dots"
            aria-hidden="true"
            className="flex items-center gap-1.5"
          >
            {dots.map((d) => (
              <span
                key={d}
                className={`h-1.5 rounded-[3px] ${d === slide ? "w-[18px] bg-foreground" : "w-1.5 bg-border-strong"}`}
              />
            ))}
          </div>
        ) : null}
      </div>

      <Lightbox
        photos={photos}
        index={index}
        meta={meta}
        label={label}
        onIndex={browse}
        onClose={close}
        returnFocusTo={() => opener.current}
      />
    </section>
  );
}
