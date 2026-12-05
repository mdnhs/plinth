// client: caption input and hover/focus actions of one admin gallery tile (EXP-037, EXP-053)
"use client";

import Image from "next/image";
import type { KeyboardEvent, MouseEvent, PointerEvent } from "react";
import { Icon } from "@/shared/ui/icon/icon";

export type GalleryItemState = "default" | "dragging" | "uploading" | "error";

export type GalleryItemProps = {
  state: GalleryItemState;
  /** 1-based position; 1 is the cover. */
  position: number;
  total: number;
  thumbUrl?: string | null;
  caption: string;
  onCaptionChange?: (caption: string) => void;
  /** Uploading: 0..1. */
  progress?: number;
  /** Uploading: the file name shown in the caption field. */
  fileName?: string;
  /** Error: "Upload failed · 8.2 MB" and the caption field message. */
  errorTitle?: string;
  errorMessage?: string;
  onRetry?: () => void;
  /** Error: removes the tile (not drawn in `152:6663`; shown on hover or focus like Replace / Delete). */
  onDismiss?: () => void;
  onReplace?: () => void;
  onDelete?: () => void;
  /**
   * Mobile tile (`2062:13710`, OD-121): fills its grid column (155 at 390), is not tilted while dragged, and the
   * whole tile is one button that opens the photo's actions (caption, cover, replace, delete); a long press on it
   * starts the drag and its keys reorder (Space, arrows, Space, Escape). No Replace / Delete / handle buttons and
   * no caption input are rendered: touch has no hover to reveal them and they would be sub-44px targets.
   */
  mobile?: {
    onOpenActions: () => void;
    onLongPress: (event: PointerEvent<HTMLButtonElement>) => void;
    onKeyDown?: (event: KeyboardEvent<HTMLButtonElement>) => void;
    onKeyUp?: (event: KeyboardEvent<HTMLButtonElement>) => void;
    onContextMenu?: (event: MouseEvent<HTMLButtonElement>) => void;
  };
  /** Mobile: id of the text that explains the tile button's keys. */
  describedBy?: string;
  handle?: {
    pressed: boolean;
    disabled?: boolean;
    onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
    onPointerDown: (event: PointerEvent<HTMLButtonElement>) => void;
  };
};

const BADGE =
  "flex size-[22px] shrink-0 items-center justify-center rounded-full bg-background text-label-badge-small text-foreground";
const TILE_BUTTON =
  "flex size-7 cursor-pointer items-center justify-center rounded-md bg-background text-foreground outline-none hover:bg-accent focus-visible:ring-focus";

/**
 * `Admin / Gallery Item` (`152:6663`, 212 wide): a 141px thumbnail (1px `border`, radius 10) and a 34px caption
 * field (1px `input`, radius 8, padding 0/10) 8 apart. Default: order badge (22px, `background`, Label/Badge Small)
 * and the `accent-500` Cover pill on photo 1. Hover/focus: 25% black scrim, Replace and Delete (28px, radius 8)
 * top-right, the drag handle bottom-left. Dragging: 2px `accent-500` ring, Shadow/lg, tilted, `accent-500` handle.
 * Uploading: `foreground` scrim, "Uploading · 64%" and a 4px `accent-500` bar on a `background` track. Error:
 * `destructive-subtle` thumb, alert, "Upload failed · <size>", Retry; the caption field shows the reason.
 */
export function GalleryItem({
  state,
  position,
  total,
  thumbUrl,
  caption,
  onCaptionChange,
  progress = 0,
  fileName,
  errorTitle,
  errorMessage,
  onRetry,
  onDismiss,
  onReplace,
  onDelete,
  handle,
  mobile,
  describedBy,
}: GalleryItemProps) {
  const dragging = state === "dragging";
  const percent = Math.round(progress * 100);
  const name = `Photo ${position} of ${total}${caption.trim() ? `, ${caption.trim()}` : ""}`;
  return (
    <div
      role="group"
      aria-label={name}
      data-testid={
        state === "error"
          ? "gallery-item-error"
          : state === "uploading"
            ? "gallery-item-uploading"
            : "gallery-item"
      }
      data-slot="gallery-item"
      data-state={state}
      className={`group/tile relative flex flex-col gap-space-2 ${mobile ? "w-full" : "w-[212px]"} ${dragging ? `z-10 drop-shadow-[0_24px_24px_rgb(0_0_0/0.16)] ${mobile ? "" : "rotate-2"}` : ""}`}
    >
      <div
        data-slot="gallery-item-thumb"
        className={[
          "relative h-[141px] w-full overflow-hidden rounded-[10px]",
          state === "error"
            ? "border border-destructive-border bg-destructive-subtle"
            : dragging
              ? "border-2 border-accent-500 bg-muted"
              : "border border-border bg-muted",
        ].join(" ")}
      >
        {thumbUrl && state !== "error" && state !== "uploading" ? (
          <Image
            src={thumbUrl}
            alt=""
            fill
            unoptimized
            sizes="212px"
            className="pointer-events-none object-cover"
          />
        ) : null}
        {state === "uploading" ? (
          <div aria-hidden="true" className="absolute -inset-px bg-foreground" />
        ) : null}
        {state === "default" ? (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -inset-px bg-black/25 opacity-0 group-hover/tile:opacity-100 group-has-[:focus-visible]/tile:opacity-100"
          />
        ) : null}

        <div
          data-slot="gallery-item-badges"
          className={`pointer-events-none absolute flex items-start gap-space-1 ${dragging ? "top-1.5 left-1.5" : "top-[7px] left-[7px]"}`}
        >
          <span aria-hidden="true" className={BADGE}>
            {position}
          </span>
          {position === 1 && state !== "error" ? (
            <span
              data-slot="gallery-item-cover"
              className="flex h-[22px] items-center rounded-full bg-accent-500 px-space-2 text-label-badge-small text-accent-950"
            >
              Cover
            </span>
          ) : null}
        </div>

        {mobile && dragging ? (
          // The lifted look of `2062:13710` draws the handle; on touch it is decoration only.
          <span
            aria-hidden="true"
            data-slot="gallery-item-handle"
            className="absolute bottom-1.5 left-1.5 flex size-7 items-center justify-center rounded-md bg-accent-500 text-accent-950"
          >
            <Icon name="drag-drop-vertical" size={16} />
          </span>
        ) : null}
        {!mobile && (state === "default" || state === "dragging") ? (
          <>
            {state === "default" ? (
              <div className="absolute top-[7px] right-[7px] flex gap-space-1 opacity-0 group-hover/tile:opacity-100 group-has-[:focus-visible]/tile:opacity-100">
                <button
                  type="button"
                  aria-label={`Replace photo ${position}`}
                  onClick={onReplace}
                  className={TILE_BUTTON}
                >
                  <Icon name="pencil-edit-02" size={16} />
                </button>
                <button
                  type="button"
                  aria-label={`Delete photo ${position}`}
                  onClick={onDelete}
                  className={TILE_BUTTON}
                >
                  <Icon name="delete-02" size={16} />
                </button>
              </div>
            ) : null}
            {handle ? (
              <button
                type="button"
                aria-label={`Reorder photo ${position}`}
                aria-pressed={handle.pressed}
                disabled={handle.disabled}
                onKeyDown={handle.onKeyDown}
                onPointerDown={handle.onPointerDown}
                data-slot="gallery-item-handle"
                className={[
                  "absolute flex size-7 cursor-grab touch-none items-center justify-center rounded-md outline-none focus-visible:ring-focus active:cursor-grabbing",
                  dragging
                    ? "bottom-1.5 left-1.5 bg-accent-500 text-accent-950"
                    : "bottom-[7px] left-[7px] bg-background text-foreground opacity-0 group-hover/tile:opacity-100 group-has-[:focus-visible]/tile:opacity-100",
                ].join(" ")}
              >
                <Icon name="drag-drop-vertical" size={16} />
              </button>
            ) : null}
          </>
        ) : null}

        {state === "uploading" ? (
          <div
            className="absolute right-[15px] bottom-[13px] left-[15px] flex flex-col gap-space-1-5"
            role="status"
          >
            <span className="text-caption leading-4 text-background">Uploading · {percent}%</span>
            <span
              aria-hidden="true"
              className="relative h-1 w-full overflow-hidden rounded-[2px] bg-background"
            >
              <span
                className="absolute inset-y-0 left-0 rounded-[2px] bg-accent-500"
                style={{ width: `${percent}%` }}
              />
            </span>
          </div>
        ) : null}

        {state === "error" && onDismiss ? (
          <div
            className={`absolute top-[7px] right-[7px] flex ${mobile ? "" : "opacity-0 group-hover/tile:opacity-100 group-has-[:focus-visible]/tile:opacity-100"}`}
          >
            <button
              type="button"
              aria-label={`Remove failed upload ${fileName ?? `photo ${position}`}`}
              onClick={onDismiss}
              // On touch the button is always shown, with a 44px hit area around the 28px square.
              className={`${TILE_BUTTON} ${mobile ? "relative after:absolute after:-inset-2" : ""}`}
            >
              <Icon name="delete-02" size={16} />
            </button>
          </div>
        ) : null}
        {state === "error" ? (
          <div className="absolute top-1/2 left-1/2 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-space-1-5">
            <Icon name="alert-circle" size={20} className="text-destructive" />
            <span className="text-label-small leading-[18px] whitespace-nowrap text-destructive-strong dark:text-foreground">
              {errorTitle}
            </span>
            <button
              type="button"
              onClick={onRetry}
              className={`flex cursor-pointer items-center gap-space-1 rounded-xs text-label-small leading-[18px] text-foreground outline-none focus-visible:ring-focus ${mobile ? "relative after:absolute after:-inset-x-3 after:-inset-y-[13px]" : ""}`}
            >
              <Icon name="refresh" size={14} />
              Retry
            </button>
          </div>
        ) : null}
      </div>

      {mobile && (state === "default" || state === "dragging") ? (
        // The caption is edited in the photo's actions sheet; the tile shows it in the field's look.
        <div
          data-slot="gallery-item-caption"
          className="flex h-[34px] w-full items-center overflow-hidden rounded-md border border-input bg-background px-[10px] text-body-small text-foreground"
        >
          <span className={`truncate ${caption.trim() ? "" : "text-muted-foreground"}`}>
            {caption.trim() || "Add a caption…"}
          </span>
        </div>
      ) : state === "default" || state === "dragging" ? (
        <input
          aria-label={`Caption for photo ${position} of ${total}`}
          value={caption}
          maxLength={120}
          placeholder="Add a caption…"
          onChange={(e) => onCaptionChange?.(e.target.value)}
          data-slot="gallery-item-caption"
          className="h-[34px] w-full truncate rounded-md border border-input bg-background px-[10px] text-body-small text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-focus"
        />
      ) : (
        <div
          data-slot="gallery-item-caption"
          className="flex h-[34px] w-full items-center overflow-hidden rounded-md border border-input bg-surface-subtle px-[10px]"
        >
          <span
            className={`truncate text-body-small ${state === "error" ? "text-destructive" : "text-muted-foreground"}`}
          >
            {state === "error" ? errorMessage : fileName}
          </span>
        </div>
      )}
      {mobile && (state === "default" || state === "dragging") ? (
        <button
          type="button"
          aria-label={`Actions for photo ${position}`}
          aria-describedby={describedBy}
          data-slot="gallery-item-open"
          onClick={mobile.onOpenActions}
          onPointerDown={mobile.onLongPress}
          onKeyDown={mobile.onKeyDown}
          onKeyUp={mobile.onKeyUp}
          onContextMenu={(e) => {
            e.preventDefault();
            mobile.onContextMenu?.(e);
          }}
          className="absolute inset-0 cursor-pointer rounded-[10px] outline-none select-none [-webkit-touch-callout:none] focus-visible:ring-focus"
        />
      ) : null}
    </div>
  );
}
