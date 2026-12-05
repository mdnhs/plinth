// client: Add photos picker, long-press/keyboard reorder and the photo actions sheet of the mobile gallery (EXP-053)
"use client";

import { useRef, useState } from "react";
import type { ExperienceGalleryItemRow } from "@/server/db/schema";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { Icon } from "@/shared/ui/icon/icon";
import { Sheet } from "@/shared/ui/sheet";
import { formatMegabytes } from "../../lib/upload";
import { EXPERIENCE_LIMITS } from "../../schemas/experience";
import { MobileGroupLabel } from "./editor-card";
import { useLiftedTile } from "./gallery-card";
import { GalleryItem } from "./gallery-item";
import { mediaUrl } from "./logo-tile";
import { ActionsSheet, ActionsSheetItem } from "./mobile-actions-sheet";
import { thumbKey, type GalleryEditor } from "./use-gallery-editor";

export type MobileGalleryProps = {
  gallery: ExperienceGalleryItemRow[];
  onChange: (gallery: ExperienceGalleryItemRow[]) => void;
  publicBaseUrl: string | null;
  disabled: boolean;
  editor: GalleryEditor;
};

/**
 * Mobile gallery `2062:13710` (EXP-053): "GALLERY · N / 20", the card (padding 16, gap 14) with the Add photos tile
 * (`154:220`: `surface-subtle`, dashed `border-strong`, radius 12, padding 12/14, gap 12; `accept="image/*"`, several
 * files), the hint, the 2-column grid of `Admin / Gallery Item` (gaps 14 / 12) with the "Drop here" placeholder
 * (`154:417`) while a photo is dragged, and the footnote. Tapping a photo opens its actions (OD-121).
 */
export function MobileGallery({
  gallery,
  onChange,
  publicBaseUrl,
  disabled,
  editor,
}: MobileGalleryProps) {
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

  return (
    <div
      role="group"
      aria-labelledby="experience-mobile-gallery-label"
      data-testid="experience-mobile-gallery"
      className="flex flex-col gap-space-4"
    >
      {/* Figma sets two spaces around the dot (`154:166`, pre-wrap). */}
      <MobileGroupLabel id="experience-mobile-gallery-label" preWrap>
        {`Gallery  ·  ${editor.count} / ${EXPERIENCE_LIMITS.gallery}`}
      </MobileGroupLabel>
      <div
        data-slot="experience-mobile-gallery-card"
        className="flex flex-col gap-[14px] rounded-xl border border-border bg-card p-space-4"
      >
        {/* Add photos 154:220. */}
        <button
          type="button"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
          data-slot="experience-mobile-gallery-add"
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
              Camera or photo library · up to 5 MB each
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

        {gallery.length + editor.pending.length > 0 ? (
          <div
            ref={gridRef}
            data-testid="experience-mobile-gallery-grid"
            className="relative grid grid-cols-[repeat(2,minmax(0,155px))] items-start gap-x-space-3 gap-y-[14px] sm:grid-cols-2"
          >
            {gallery.map((photo, index) => {
              const lifted = reorder.pointerId === photo.id;
              return (
                <div key={photo.id} ref={reorder.register(photo.id)} data-slot="gallery-slot">
                  {lifted ? (
                    <div
                      data-slot="experience-gallery-drop"
                      className="flex h-[146px] w-full items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-accent-500 bg-brand-subtle text-label-small text-brand-foreground"
                    >
                      Drop here
                    </div>
                  ) : (
                    <GalleryItem
                      state={reorder.keyboardId === photo.id ? "dragging" : "default"}
                      position={index + 1}
                      total={total}
                      thumbUrl={mediaUrl(publicBaseUrl, thumbKey(photo))}
                      caption={photo.caption}
                      onCaptionChange={(caption) => editor.setCaption(photo.id, caption)}
                      onReplace={() => editor.replace(photo.id)}
                      onDelete={() => editor.remove(photo.id)}
                      mobile={{
                        onOpenActions: () => setActionsFor(photo.id),
                        onLongPress: (e) => {
                          const slot = e.currentTarget.closest("[data-slot=gallery-slot]");
                          reorder.onLongPressPointerDown(photo.id, e, (point) => lift(slot, point));
                        },
                      }}
                      handle={{
                        pressed: reorder.keyboardId === photo.id,
                        disabled,
                        onKeyDown: (e) => reorder.onHandleKeyDown(photo.id, e),
                        onPointerDown: (e) => {
                          lift(e.currentTarget.closest("[data-slot=gallery-slot]"), {
                            x: e.clientX,
                            y: e.clientY,
                          });
                          reorder.onHandlePointerDown(photo.id, e);
                        },
                      }}
                    />
                  )}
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
                data-slot="experience-gallery-lifted"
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
                  handle={{ pressed: true, onKeyDown: () => {}, onPointerDown: () => {} }}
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
            title={`Photo ${actionsIndex + 1}`}
            subtitle={gallery[actionsIndex]!.caption.trim() || undefined}
          >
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
