// client: Add photos picker, long-press/keyboard reorder and the photo actions sheet of the mobile gallery (EXP-053)
"use client";

import { useCallback, useRef, useState, type KeyboardEvent } from "react";
import type { GalleryItemRow } from "@/server/db/schema";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { Sheet } from "@/shared/ui/sheet";
import { mediaUrl, thumbKey } from "../lib/media";
import { formatMegabytes, formatSizeLimit } from "../lib/upload";
import type { GalleryEditor } from "../lib/use-gallery-editor";
import { ActionsSheet, ActionsSheetItem } from "./actions-sheet";
import { MobileGroupLabel, type SlotPrefix } from "./editor-card";
import { useLiftedTile } from "./gallery-card";
import { GalleryItem } from "./gallery-item";

export type MobileGalleryProps = SlotPrefix & {
  gallery: GalleryItemRow[];
  onChange: (gallery: GalleryItemRow[]) => void;
  publicBaseUrl: string | null;
  disabled: boolean;
  editor: GalleryEditor;
  /** The group label before `· N / max` (default "Gallery"). */
  title?: string;
};

/**
 * Mobile gallery `2062:13710` (EXP-053): "GALLERY · N / max", the card (padding 16, gap 14) with the Add photos tile
 * (`154:220`: `surface-subtle`, dashed `border-strong`, radius 12, padding 12/14, gap 12; `accept="image/*"`, several
 * files), the hint, the 2-column grid of `Admin / Gallery Item` (gaps 14 / 12) with the "Drop here" placeholder
 * (`154:417`) while a photo is dragged, and the footnote. Tapping a photo opens its actions (OD-121): caption,
 * Make cover, Replace, Delete. The tile button is also the keyboard handle: Space picks up and drops, arrows move,
 * Escape cancels, Enter opens the actions.
 */
export function MobileGallery({
  slotPrefix,
  gallery,
  onChange,
  publicBaseUrl,
  disabled,
  editor,
  title = "Gallery",
}: MobileGalleryProps) {
  const labelId = `${slotPrefix}-mobile-gallery-label`;
  const keysId = `${slotPrefix}-mobile-gallery-keys`;
  const inputRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const { drag, lift } = useLiftedTile(gridRef);
  const [actionsFor, setActionsFor] = useState<string | null>(null);

  const reorder = useReorderList({
    items: gallery,
    getId: (p) => p.id,
    getLabel: (p) => `Photo ${gallery.findIndex((g) => g.id === p.id) + 1}`,
    onPreview: onChange,
    onCommit: (next) => onChange(next),
    disabled,
  });

  const total = gallery.length;
  const dragged = reorder.pointerId ? gallery.find((p) => p.id === reorder.pointerId) : undefined;
  const draggedIndex = dragged ? gallery.indexOf(dragged) : -1;
  const actionsIndex = gallery.findIndex((p) => p.id === actionsFor);
  const { bindTouchArea } = reorder;
  const setGridRef = useCallback(
    (el: HTMLDivElement | null) => {
      gridRef.current = el;
      return bindTouchArea(el);
    },
    [bindTouchArea],
  );

  /** Space, arrows and Escape reorder; Enter opens the actions unless a move is running (then it drops). */
  const onTileKeyDown = (id: string, event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "Enter" && reorder.keyboardId !== id) return;
    reorder.onHandleKeyDown(id, event);
  };

  return (
    <div
      role="group"
      aria-labelledby={labelId}
      data-testid={`${slotPrefix}-mobile-gallery`}
      className="flex flex-col gap-space-4"
    >
      {/* Figma sets two spaces around the dot (`154:166`, pre-wrap). */}
      <MobileGroupLabel slotPrefix={slotPrefix} id={labelId} preWrap>
        {`${title}  ·  ${editor.count} / ${editor.max}`}
      </MobileGroupLabel>
      <div
        data-slot={`${slotPrefix}-mobile-gallery-card`}
        className="flex flex-col gap-[14px] rounded-xl border border-border bg-card p-space-4"
      >
        {/* Add photos 154:220. */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          data-slot={`${slotPrefix}-mobile-gallery-add`}
          className="flex w-full cursor-pointer items-center gap-space-3 rounded-[12px] border border-dashed border-border-strong bg-surface-subtle px-[14px] py-space-3 text-left outline-none focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-60"
        >
          <span
            aria-hidden="true"
            className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-border bg-background text-foreground"
          >
            <Icon name="upload-04" size={20} />
          </span>
          <span className="flex min-w-px flex-1 flex-col gap-space-0-5">
            <span className="text-label-strong leading-[19px] text-foreground">Add photos</span>
            <span className="text-caption leading-4 text-muted-foreground">
              {`Camera or photo library · up to ${formatSizeLimit(editor.maxBytes)} each`}
            </span>
          </span>
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*"
          className="sr-only"
          aria-hidden="true"
          aria-label="Add photos"
          tabIndex={-1}
          disabled={disabled}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            editor.addFiles(files);
          }}
        />
        <p className="text-caption leading-4 text-muted-foreground">
          Press and hold a photo to reorder. The first one is the cover.
        </p>

        <p className="sr-only" aria-live="polite">
          {reorder.announcement}
        </p>
        <p id={keysId} className="sr-only">
          Enter opens the photo&apos;s actions. Space picks it up to reorder with the arrow keys.
        </p>

        {gallery.length + editor.pending.length > 0 ? (
          <div
            ref={setGridRef}
            data-testid={`${slotPrefix}-mobile-gallery-grid`}
            className="relative grid grid-cols-[repeat(2,minmax(0,155px))] items-start gap-x-space-3 gap-y-[14px] sm:grid-cols-2"
          >
            {gallery.map((photo, index) => {
              const lifted = reorder.pointerId === photo.id;
              return (
                <div key={photo.id} ref={reorder.register(photo.id)} data-slot="gallery-slot">
                  {lifted ? (
                    <div
                      data-slot={`${slotPrefix}-gallery-drop`}
                      className="flex h-[146px] w-full items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-accent-500 bg-brand-subtle text-label-small text-brand-foreground"
                    >
                      Drop here
                    </div>
                  ) : null}
                  {/* The lifted tile stays in the DOM, only hidden: the finger's touch events keep targeting its
                      button, and must keep bubbling to the grid's touchmove listener that stops the scroll. */}
                  <div className={lifted ? "hidden" : undefined}>
                    <GalleryItem
                      state={reorder.keyboardId === photo.id ? "dragging" : "default"}
                      position={index + 1}
                      total={total}
                      thumbUrl={mediaUrl(publicBaseUrl, thumbKey(photo))}
                      caption={photo.caption}
                      describedBy={disabled ? undefined : keysId}
                      mobile={{
                        onOpenActions: () => {
                          if (reorder.keyboardId === null) setActionsFor(photo.id);
                        },
                        onLongPress: (e) => {
                          const slot = e.currentTarget.closest("[data-slot=gallery-slot]");
                          reorder.onLongPressPointerDown(photo.id, e, (point) => lift(slot, point));
                        },
                        onKeyDown: (e) => onTileKeyDown(photo.id, e),
                        // Space activates a button on keyup: it picked the photo up or dropped it instead.
                        onKeyUp: (e) => {
                          if (e.key === " ") e.preventDefault();
                        },
                        onContextMenu: reorder.onContextMenu,
                      }}
                    />
                  </div>
                </div>
              );
            })}
            {editor.pending.map((tile, i) => (
              <div key={tile.id} data-slot="gallery-slot">
                <GalleryItem
                  state={tile.status}
                  position={total + i + 1}
                  total={total + editor.pending.length}
                  caption=""
                  fileName={tile.file.name}
                  progress={tile.progress}
                  errorTitle={`Upload failed · ${formatMegabytes(tile.file.size)}`}
                  errorMessage={tile.message}
                  onRetry={() => editor.retry(tile)}
                  onDismiss={() => editor.dismiss(tile.id)}
                  mobile={{ onOpenActions: () => {}, onLongPress: () => {} }}
                />
              </div>
            ))}
            {dragged && drag ? (
              <div
                aria-hidden="true"
                inert
                data-slot={`${slotPrefix}-gallery-lifted`}
                className="pointer-events-none absolute top-0 left-0"
                style={{ transform: `translate(${drag.x}px, ${drag.y}px)`, width: drag.width }}
              >
                <GalleryItem
                  state="dragging"
                  position={draggedIndex + 1}
                  total={total}
                  thumbUrl={mediaUrl(publicBaseUrl, thumbKey(dragged))}
                  caption={dragged.caption}
                  mobile={{ onOpenActions: () => {}, onLongPress: () => {} }}
                />
              </div>
            ) : null}
          </div>
        ) : null}

        <p className="text-caption leading-4 text-muted-foreground">
          Tap a photo to edit its caption, make it the cover, or delete it.
        </p>
      </div>

      <Sheet open={actionsFor !== null} onOpenChange={(open) => !open && setActionsFor(null)}>
        {actionsIndex >= 0 ? (
          <ActionsSheet
            slotPrefix={slotPrefix}
            title={`Photo ${actionsIndex + 1}`}
            subtitle={gallery[actionsIndex]!.caption.trim() || undefined}
            focusSheet
          >
            <div data-slot="photo-sheet-caption" className="px-space-2 pb-space-2">
              {/* The 44px Input box: on a phone the caption is edited here, not in the 34px tile field. */}
              <Input
                label="Caption"
                counter={`${gallery[actionsIndex]!.caption.length} / 120`}
                value={gallery[actionsIndex]!.caption}
                maxLength={120}
                placeholder="Add a caption…"
                onChange={(e) => editor.setCaption(gallery[actionsIndex]!.id, e.target.value)}
              />
            </div>
            {actionsIndex > 0 ? (
              <ActionsSheetItem
                icon="image-01"
                onClick={() => editor.makeCover(gallery[actionsIndex]!.id)}
              >
                Make cover
              </ActionsSheetItem>
            ) : null}
            <ActionsSheetItem
              icon="upload-04"
              disabled={disabled}
              onClick={() => editor.replace(gallery[actionsIndex]!.id)}
            >
              Replace
            </ActionsSheetItem>
            <ActionsSheetItem
              icon="delete-02"
              destructive
              separated
              onClick={() => editor.remove(gallery[actionsIndex]!.id)}
            >
              Delete
            </ActionsSheetItem>
          </ActionsSheet>
        ) : null}
      </Sheet>
    </div>
  );
}
