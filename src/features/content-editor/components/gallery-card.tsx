// client: multi-file dropzone, upload progress tiles and drag/keyboard reorder of the gallery (EXP-037, EXP-038)
"use client";

import {
  useCallback,
  useRef,
  useState,
  type DragEvent,
  type PointerEvent,
  type RefObject,
} from "react";
import type { GalleryItemRow } from "@/server/db/schema";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { mediaUrl, thumbKey } from "../lib/media";
import { formatMegabytes, formatSizeLimit } from "../lib/upload";
import type { GalleryEditor } from "../lib/use-gallery-editor";
import { EditorCard, type SlotPrefix } from "./editor-card";
import { GalleryItem } from "./gallery-item";

export type GalleryCardProps = SlotPrefix & {
  gallery: GalleryItemRow[];
  onChange: (gallery: GalleryItemRow[]) => void;
  publicBaseUrl: string | null;
  disabled: boolean;
  /** The shared upload queue and photo edits (one per editor, also used by the mobile gallery). */
  editor: GalleryEditor;
  title: string;
  /** The card header caption. */
  description: string;
  /** The caption under the grid. */
  footnote: string;
};

/**
 * The lifted tile that follows the pointer while a photo is dragged (`152:6612` desktop, `154:451` mobile): its
 * position inside the grid, kept until the pointer is released.
 */
export function useLiftedTile(gridRef: RefObject<HTMLElement | null>) {
  const [drag, setDrag] = useState<{ x: number; y: number; width: number } | null>(null);
  const lift = useCallback(
    (slot: Element | null, point: { x: number; y: number }) => {
      const tile = slot?.getBoundingClientRect();
      const grid = gridRef.current?.getBoundingClientRect();
      if (!tile || !grid) return;
      const dx = point.x - tile.left;
      const dy = point.y - tile.top;
      setDrag({ x: point.x - grid.left - dx, y: point.y - grid.top - dy, width: tile.width });
      const move = (e: globalThis.PointerEvent) => {
        const g = gridRef.current?.getBoundingClientRect();
        if (g)
          setDrag({ x: e.clientX - g.left - dx, y: e.clientY - g.top - dy, width: tile.width });
      };
      const end = () => {
        setDrag(null);
        window.removeEventListener("pointermove", move);
        window.removeEventListener("pointerup", end);
        window.removeEventListener("pointercancel", end);
      };
      window.addEventListener("pointermove", move);
      window.addEventListener("pointerup", end);
      window.addEventListener("pointercancel", end);
    },
    [gridRef],
  );
  return { drag, lift };
}

/**
 * Gallery card `153:1113` (EXP-037, EXP-038): the dropzone, the `Photos · N / max` label row, the 3-column grid of
 * `Admin / Gallery Item` with pointer and keyboard reorder, and the footnote. Limits come from the `editor`.
 */
export function GalleryCard({
  slotPrefix,
  gallery,
  onChange,
  publicBaseUrl,
  disabled,
  editor,
  title,
  description,
  footnote,
}: GalleryCardProps) {
  const { pending, addFiles } = editor;
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const { drag, lift } = useLiftedTile(gridRef);

  const reorder = useReorderList({
    items: gallery,
    getId: (p) => p.id,
    getLabel: (p) => `Photo ${gallery.findIndex((g) => g.id === p.id) + 1}`,
    onPreview: onChange,
    onCommit: (next) => onChange(next),
    disabled,
  });

  const startPointer = (id: string, event: PointerEvent<HTMLButtonElement>) => {
    // Nothing lifts when reordering is off (a disabled handle) or for a non-primary button.
    if (!reorder.onHandlePointerDown(id, event)) return;
    lift(event.currentTarget.closest("[data-slot=gallery-slot]"), {
      x: event.clientX,
      y: event.clientY,
    });
  };

  const total = gallery.length;
  const count = editor.count;
  const dragged = reorder.pointerId ? gallery.find((p) => p.id === reorder.pointerId) : undefined;
  const draggedIndex = dragged ? gallery.indexOf(dragged) : -1;

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    addFiles(Array.from(event.dataTransfer.files ?? []));
  };

  return (
    <EditorCard
      slotPrefix={slotPrefix}
      slot={`${slotPrefix}-gallery-card`}
      title={title}
      description={description}
      bodyGap="gap-space-4"
    >
      {/* Dropzone 153:1118: `surface-subtle`, 1px dashed `border-strong`, radius 12, padding 16, gap 14. */}
      <div
        data-slot={`${slotPrefix}-dropzone`}
        data-over={over || undefined}
        aria-disabled={disabled || undefined}
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        className="flex items-center gap-space-3-5 rounded-[12px] border border-dashed border-border-strong bg-surface-subtle p-space-4 data-[over]:border-brand data-[over]:bg-brand-subtle aria-disabled:opacity-60"
      >
        <span
          aria-hidden="true"
          className="flex size-11 shrink-0 items-center justify-center rounded-[10px] border border-border bg-background text-foreground"
        >
          <Icon name="upload-04" size={20} />
        </span>
        <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
          <span className="text-label-strong text-foreground">
            Drop photos here, or click to browse
          </span>
          <span className="text-caption leading-4 text-muted-foreground">
            {`JPG, PNG or WebP · up to ${formatSizeLimit(editor.maxBytes)} each · max ${editor.max} photos. You can select several at once.`}
          </span>
        </div>
        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          aria-hidden="true"
          aria-label="Upload photos"
          tabIndex={-1}
          disabled={disabled}
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = "";
            addFiles(files);
          }}
        />
        <Button
          variant="outline"
          leadingIcon="upload-04"
          disabled={disabled}
          onClick={() => inputRef.current?.click()}
        >
          Upload photos
        </Button>
      </div>
      {/* Label row 153:1125: Label/Default "Photos", Caption hint and counter, gap 8. */}
      <div data-slot={`${slotPrefix}-gallery-label`} className="flex items-center gap-space-2">
        <span className="text-label-default leading-5 text-foreground">Photos</span>
        <span className="min-w-px flex-1 text-caption leading-4 text-muted-foreground">
          · Drag ⠿ to reorder
        </span>
        <span className="text-caption leading-4 whitespace-nowrap text-muted-foreground">
          {count} / {editor.max}
        </span>
      </div>

      <p className="sr-only" aria-live="polite">
        {reorder.announcement}
      </p>

      {/* Grid 153:1129: 3 columns of 212, gaps 20 (rows) / 17 (columns). */}
      {gallery.length + pending.length > 0 ? (
        <div
          ref={gridRef}
          data-slot={`${slotPrefix}-gallery-grid`}
          className="relative flex flex-wrap content-start gap-x-[17px] gap-y-5"
        >
          {gallery.map((photo, index) => {
            const isPointerDragged = reorder.pointerId === photo.id;
            return (
              <div key={photo.id} ref={reorder.register(photo.id)} data-slot="gallery-slot">
                {isPointerDragged ? (
                  <div
                    data-slot={`${slotPrefix}-gallery-drop`}
                    className="flex h-[183px] w-[212px] items-center justify-center rounded-[10px] border-[1.5px] border-dashed border-accent-500 bg-brand-subtle text-label-small text-brand-foreground"
                  >
                    Drop here · position {index + 1}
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
                    handle={{
                      pressed: reorder.keyboardId === photo.id,
                      disabled,
                      onKeyDown: (e) => reorder.onHandleKeyDown(photo.id, e),
                      onPointerDown: (e) => startPointer(photo.id, e),
                    }}
                  />
                )}
              </div>
            );
          })}
          {pending.map((tile, i) => (
            <div key={tile.id} data-slot="gallery-slot">
              <GalleryItem
                state={tile.status}
                position={total + i + 1}
                total={total + pending.length}
                caption=""
                fileName={tile.file.name}
                progress={tile.progress}
                errorTitle={`Upload failed · ${formatMegabytes(tile.file.size)}`}
                errorMessage={tile.message}
                onRetry={() => editor.retry(tile)}
                onDismiss={() => editor.dismiss(tile.id)}
              />
            </div>
          ))}
          {dragged && drag ? (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-0"
              style={{ transform: `translate(${drag.x}px, ${drag.y}px)` }}
            >
              <GalleryItem
                state="dragging"
                position={draggedIndex + 1}
                total={total}
                thumbUrl={mediaUrl(publicBaseUrl, thumbKey(dragged))}
                caption={dragged.caption}
                handle={{ pressed: true, onKeyDown: () => {}, onPointerDown: () => {} }}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      <p className="text-caption leading-4 text-muted-foreground">{footnote}</p>
    </EditorCard>
  );
}
