// client: modal dialog with focus trap, keyboard and swipe browsing, driven by the ?photo= URL state (nuqs).
"use client";

import { Dialog } from "radix-ui";
import { useEffect, useRef } from "react";
import { GALLERY_PHOTO_WIDTHS } from "@/shared/lib/r2-image-loader";
import { Icon } from "@/shared/ui/icon/icon";
import { R2Image } from "@/shared/ui/r2-image";

export type GalleryPhoto = { url: string; width: number; height: number; caption: string };

export type LightboxProps = {
  photos: GalleryPhoto[];
  /** Open photo, 0-based; null when closed. */
  index: number | null;
  /** The line under the caption (Experience: `Mon YYYY  ·  Company`). */
  meta: string;
  /** What the gallery belongs to: the dialog title is `<label> gallery`. */
  label: string;
  /** Browse to another photo, 0-based. */
  onIndex: (index: number) => void;
  onClose: () => void;
  /** The element that opened the dialog: focus returns to it on close (EXP-067). */
  returnFocusTo?: () => HTMLElement | null;
};

const THUMB_WINDOW = 6;
const SWIPE_PX = 40;

const roundButton =
  "flex shrink-0 cursor-pointer items-center justify-center rounded-full border border-background bg-background text-foreground outline-none focus-visible:ring-focus aria-disabled:cursor-not-allowed aria-disabled:opacity-50";

/**
 * Gallery lightbox (EXP-066, EXP-067): Figma `Experience / Gallery lightbox — Desktop` `2062:13849` (1440x900, fill
 * `foreground`): counter (Label/Nav `background`, 40/32), 40px close circle (right 40, top 22), the 960x640 photo
 * (radius 12) at top 84, 48px previous / next circles 72px outside the photo, caption (Label/Strong) and
 * `Mon YYYY · Company` (Label/Nav) 16px under the photo, "Esc to close · ← → to browse" (Label/Small) right-aligned,
 * and the 72x48 thumbnail strip (radius 6, gap 8; current with a 2px `background` border, others 45%) 36px lower.
 * Below `lg` the OD-106 layout: full-width photo, swipe, no hint, scrollable thumbnails. No wrap at the ends.
 */
export function Lightbox({
  photos,
  index,
  meta,
  label,
  onIndex,
  onClose,
  returnFocusTo,
}: LightboxProps) {
  const start = useRef<number | null>(null);
  const content = useRef<HTMLDivElement>(null);
  const inerted = useRef<HTMLElement[]>([]);
  const releaseInert = () => {
    for (const el of inerted.current) el.inert = false;
    inerted.current = [];
  };
  const open = index !== null;
  const current = index ?? 0;
  const photo = photos[current];
  const count = photos.length;
  const windowStart = Math.floor(current / THUMB_WINDOW) * THUMB_WINDOW;
  const windowEnd = Math.min(count, windowStart + THUMB_WINDOW);
  const after = count - windowEnd;
  // The page behind the modal is inert (Radix only hides it from assistive tech), so Tab can never reach it.
  useEffect(() => {
    if (!open) return;
    const portal = content.current?.closest("[data-radix-portal]") ?? content.current;
    const others = [...document.body.children].filter(
      (el): el is HTMLElement =>
        el instanceof HTMLElement && !el.contains(portal ?? null) && !el.inert,
    );
    for (const el of others) el.inert = true;
    inerted.current = others;
    return releaseInert;
  }, [open]);

  const go = (next: number) => {
    if (next >= 0 && next < count && next !== current) onIndex(next);
  };

  return (
    <Dialog.Root open={open} onOpenChange={(next) => (next ? null : onClose())}>
      <Dialog.Portal>
        <Dialog.Content
          ref={content}
          data-slot="lightbox"
          aria-describedby={undefined}
          onCloseAutoFocus={(event) => {
            // Closing goes back in history (the URL state), so focus is put back on the opener explicitly.
            releaseInert();
            const opener = returnFocusTo?.();
            if (opener?.isConnected) {
              event.preventDefault();
              opener.focus();
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") go(current - 1);
            else if (event.key === "ArrowRight") go(current + 1);
          }}
          className="fixed inset-0 z-50 flex flex-col items-center overflow-y-auto bg-foreground text-background outline-none motion-safe:data-[state=open]:animate-in motion-safe:data-[state=open]:fade-in-0"
        >
          <Dialog.Title className="sr-only">{`${label} gallery`}</Dialog.Title>
          <p
            data-slot="lightbox-counter"
            aria-live="polite"
            className="absolute top-space-8 left-space-5 text-label-nav text-background lg:left-space-10"
          >
            {current + 1} / {count}
          </p>
          <Dialog.Close
            data-slot="lightbox-close"
            aria-label="Close gallery"
            className={`${roundButton} absolute top-[22px] right-space-5 size-10 lg:right-space-10`}
          >
            <Icon name="cancel-01" size={24} />
          </Dialog.Close>

          {photo ? (
            <div
              data-slot="lightbox-stage"
              className="relative mt-[84px] aspect-[3/2] w-full shrink-0 lg:w-[min(960px,calc(100vw-480px),calc((100vh-260px)*1.5))]"
            >
              <div
                data-slot="lightbox-photo"
                className="relative size-full touch-pan-y overflow-hidden lg:rounded-[12px]"
                onPointerDown={(event) => {
                  start.current = event.clientX;
                }}
                onPointerCancel={() => {
                  start.current = null;
                }}
                onPointerUp={(event) => {
                  if (start.current === null) return;
                  const dx = event.clientX - start.current;
                  start.current = null;
                  if (dx <= -SWIPE_PX) go(current + 1);
                  else if (dx >= SWIPE_PX) go(current - 1);
                }}
              >
                <R2Image
                  key={photo.url}
                  src={photo.url}
                  widths={GALLERY_PHOTO_WIDTHS}
                  width={photo.width}
                  height={photo.height}
                  alt={photo.caption}
                  sizes="(min-width: 1024px) 960px, 100vw"
                  draggable={false}
                  className="size-full object-contain select-none"
                />
              </div>
              <button
                type="button"
                data-slot="lightbox-prev"
                aria-label="Previous photo"
                // aria-disabled, not disabled: a focused button that became disabled would drop focus out of the dialog.
                aria-disabled={current === 0}
                onClick={() => go(current - 1)}
                className={`${roundButton} absolute top-1/2 right-[calc(100%+72px)] hidden size-12 -translate-y-1/2 lg:flex`}
              >
                <Icon name="arrow-left-01" size={24} />
              </button>
              <button
                type="button"
                data-slot="lightbox-next"
                aria-label="Next photo"
                aria-disabled={current === count - 1}
                onClick={() => go(current + 1)}
                className={`${roundButton} absolute top-1/2 left-[calc(100%+72px)] hidden size-12 -translate-y-1/2 lg:flex`}
              >
                <Icon name="arrow-right-02" size={24} />
              </button>
            </div>
          ) : null}

          <div
            data-slot="lightbox-caption-row"
            className="mt-space-4 flex w-full shrink-0 items-start justify-between gap-space-4 px-space-5 lg:w-[min(960px,calc(100vw-480px),calc((100vh-260px)*1.5))] lg:px-0"
          >
            <div className="flex min-w-0 flex-col gap-[5px]">
              {photo?.caption ? (
                <p data-slot="lightbox-caption" className="text-label-strong text-background">
                  {photo.caption}
                </p>
              ) : null}
              <p
                data-slot="lightbox-meta"
                className="text-label-nav whitespace-pre text-background"
              >
                {meta}
              </p>
            </div>
            <p
              data-slot="lightbox-hint"
              className="mt-space-1 hidden text-label-small whitespace-pre text-background lg:block"
            >
              {"Esc to close  ·  ← → to browse"}
            </p>
          </div>

          <ul
            data-slot="lightbox-thumbs"
            aria-label="Photos"
            className="mt-[36px] mb-space-8 flex max-w-full shrink-0 gap-space-2 overflow-x-auto px-space-5 lg:px-0"
          >
            {photos.map((thumb, i) => (
              <li
                key={thumb.url + i}
                className={i < windowStart || i >= windowEnd ? "lg:hidden" : undefined}
              >
                <button
                  type="button"
                  data-slot="lightbox-thumb"
                  aria-label={`Photo ${i + 1} of ${count}${thumb.caption ? `, ${thumb.caption}` : ""}`}
                  aria-current={i === current ? "true" : undefined}
                  onClick={() => go(i)}
                  className={`relative block h-12 w-[72px] cursor-pointer overflow-hidden rounded-sm outline-none focus-visible:ring-focus ${
                    i === current ? "border-2 border-background" : "opacity-45"
                  }`}
                >
                  <R2Image
                    src={thumb.url}
                    widths={GALLERY_PHOTO_WIDTHS}
                    width={72}
                    height={48}
                    alt=""
                    sizes="72px"
                    className="size-full object-cover"
                  />
                </button>
              </li>
            ))}
            {after > 0 ? (
              <li className="hidden lg:block">
                <button
                  type="button"
                  data-slot="lightbox-thumb-more"
                  aria-label={`${after} more photos`}
                  onClick={() => go(windowEnd)}
                  className="flex h-12 w-[72px] cursor-pointer items-center justify-center rounded-sm bg-background text-label-strong text-foreground outline-none focus-visible:ring-focus"
                >
                  +{after}
                </button>
              </li>
            ) : null}
          </ul>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
