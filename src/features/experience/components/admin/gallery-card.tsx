// client: multi-file dropzone, upload progress tiles and drag/keyboard reorder of the gallery (EXP-037, EXP-038)
"use client";

import { useCallback, useEffect, useRef, useState, type DragEvent, type PointerEvent } from "react";
import type { ExperienceGalleryItemRow } from "@/server/db/schema";
import { useReorderList } from "@/shared/lib/use-reorder-list";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { toast } from "@/shared/ui/toast";
import { formatMegabytes, precheckUpload, type UploadResult } from "../../lib/upload";
import { EXPERIENCE_LIMITS } from "../../schemas/experience";
import { EditorCard } from "./editor-card";
import { GalleryItem } from "./gallery-item";
import { mediaUrl } from "./logo-tile";

type PendingTile = {
  id: string;
  file: File;
  status: "uploading" | "error";
  progress: number;
  /** Error: the caption field reason; `retryPicks` is true when retrying needs another file (size/type, OD-107). */
  message?: string;
  retryPicks?: boolean;
};

export type GalleryCardProps = {
  gallery: ExperienceGalleryItemRow[];
  onChange: (gallery: ExperienceGalleryItemRow[]) => void;
  publicBaseUrl: string | null;
  disabled: boolean;
  upload: (file: File, onProgress: (ratio: number) => void) => Promise<UploadResult>;
  /** Storage turned out not to be configured (409 from presign or process). */
  onStorageMissing: () => void;
};

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

function thumbKey(photo: ExperienceGalleryItemRow): string {
  const sorted = [...photo.variants].sort((a, b) => a.width - b.width);
  return sorted.find((v) => v.width >= 424)?.key ?? sorted.at(-1)?.key ?? photo.key;
}

/** Gallery card `153:1113` (EXP-037, EXP-038). */
export function GalleryCard({
  gallery,
  onChange,
  publicBaseUrl,
  disabled,
  upload,
  onStorageMissing,
}: GalleryCardProps) {
  const [pending, setPending] = useState<PendingTile[]>([]);
  const [over, setOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<{ photoId?: string; tileId?: string } | null>(null);
  const galleryRef = useRef(gallery);
  useEffect(() => {
    galleryRef.current = gallery;
  }, [gallery]);
  const gridRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<{ x: number; y: number; dx: number; dy: number } | null>(null);

  const reorder = useReorderList({
    items: gallery,
    getId: (p) => p.id,
    getLabel: (p) => `Photo ${galleryRef.current.findIndex((g) => g.id === p.id) + 1}`,
    onPreview: onChange,
    onCommit: (next) => onChange(next),
    disabled,
  });

  const runUpload = useCallback(
    async (tile: PendingTile, replacePhotoId?: string) => {
      const result = await upload(tile.file, (ratio) =>
        setPending((list) => list.map((t) => (t.id === tile.id ? { ...t, progress: ratio } : t))),
      );
      if (result.ok) {
        setPending((list) => list.filter((t) => t.id !== tile.id));
        const photo: ExperienceGalleryItemRow = {
          id: replacePhotoId ?? tile.id,
          key: result.image.key,
          variants: result.image.variants,
          width: result.image.width,
          height: result.image.height,
          caption: galleryRef.current.find((p) => p.id === replacePhotoId)?.caption ?? "",
        };
        const current = galleryRef.current;
        onChange(
          replacePhotoId
            ? current.map((p) => (p.id === replacePhotoId ? photo : p))
            : [...current, photo],
        );
        return;
      }
      if (result.kind === "storage_not_configured") onStorageMissing();
      setPending((list) =>
        list.map((t) =>
          t.id === tile.id
            ? {
                ...t,
                status: "error",
                message: result.message,
                retryPicks: result.kind === "too_large" || result.kind === "invalid_type",
              }
            : t,
        ),
      );
    },
    [onChange, onStorageMissing, upload],
  );

  const addFiles = (files: File[]) => {
    if (disabled || files.length === 0) return;
    const room =
      EXPERIENCE_LIMITS.gallery -
      galleryRef.current.length -
      pending.filter((t) => t.status === "uploading").length;
    if (room <= 0) {
      toast({
        type: "error",
        title: "You can add up to 20 photos",
        description: "Delete a photo to add another.",
      });
      return;
    }
    if (files.length > room) {
      toast({
        type: "error",
        title: "You can add up to 20 photos",
        description: `Only the first ${room} were added.`,
      });
    }
    for (const file of files.slice(0, room)) {
      const pre = precheckUpload(file, "photo");
      const tile: PendingTile = pre
        ? {
            id: newId(),
            file,
            status: "error",
            progress: 0,
            message: pre.message,
            retryPicks: true,
          }
        : { id: newId(), file, status: "uploading", progress: 0 };
      setPending((list) => [...list, tile]);
      if (!pre) void runUpload(tile);
    }
  };

  const retry = (tile: PendingTile) => {
    if (tile.retryPicks) {
      // OD-107: retrying the same oversize file cannot succeed, so Retry opens the picker for this tile.
      replaceTarget.current = { tileId: tile.id };
      replaceRef.current?.click();
      return;
    }
    const next = { ...tile, status: "uploading" as const, progress: 0, message: undefined };
    setPending((list) => list.map((t) => (t.id === tile.id ? next : t)));
    void runUpload(next);
  };

  const onReplacePicked = (file: File) => {
    const target = replaceTarget.current;
    replaceTarget.current = null;
    if (!target) return;
    const pre = precheckUpload(file, "photo");
    const id = target.tileId ?? newId();
    const tile: PendingTile = pre
      ? { id, file, status: "error", progress: 0, message: pre.message, retryPicks: true }
      : { id, file, status: "uploading", progress: 0 };
    setPending((list) =>
      target.tileId ? list.map((t) => (t.id === id ? tile : t)) : [...list, tile],
    );
    if (!pre) void runUpload(tile, target.photoId);
  };

  const startPointer = (id: string, event: PointerEvent<HTMLButtonElement>) => {
    const tile = (
      event.currentTarget.closest("[data-slot=gallery-slot]") as HTMLElement | null
    )?.getBoundingClientRect();
    const grid = gridRef.current?.getBoundingClientRect();
    if (tile && grid) {
      const dx = event.clientX - tile.left;
      const dy = event.clientY - tile.top;
      setDrag({ x: event.clientX - grid.left - dx, y: event.clientY - grid.top - dy, dx, dy });
      const move = (e: globalThis.PointerEvent) => {
        const g = gridRef.current?.getBoundingClientRect();
        if (g) setDrag({ x: e.clientX - g.left - dx, y: e.clientY - g.top - dy, dx, dy });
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
    }
    reorder.onHandlePointerDown(id, event);
  };

  const total = gallery.length;
  const count = total + pending.filter((t) => t.status === "uploading").length;
  const dragged = reorder.pointerId ? gallery.find((p) => p.id === reorder.pointerId) : undefined;
  const draggedIndex = dragged ? gallery.indexOf(dragged) : -1;

  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    addFiles(Array.from(event.dataTransfer.files ?? []));
  };

  return (
    <EditorCard
      slot="experience-gallery-card"
      title="Gallery"
      description="Photos on the detail page. Drag to reorder — the first photo is the cover."
      bodyGap="gap-space-4"
    >
      {/* Dropzone 153:1118: `surface-subtle`, 1px dashed `border-strong`, radius 12, padding 16, gap 14. */}
      <div
        data-slot="experience-dropzone"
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
            JPG, PNG or WebP · up to 5 MB each · max 20 photos. You can select several at once.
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
      <input
        ref={replaceRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        aria-hidden="true"
        aria-label="Choose a replacement photo"
        tabIndex={-1}
        disabled={disabled}
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onReplacePicked(file);
        }}
      />

      {/* Label row 153:1125: Label/Default "Photos", Caption hint and counter, gap 8. */}
      <div data-slot="experience-gallery-label" className="flex items-center gap-space-2">
        <span className="text-label-default leading-5 text-foreground">Photos</span>
        <span className="min-w-px flex-1 text-caption leading-4 text-muted-foreground">
          · Drag ⠿ to reorder
        </span>
        <span className="text-caption leading-4 whitespace-nowrap text-muted-foreground">
          {count} / {EXPERIENCE_LIMITS.gallery}
        </span>
      </div>

      <p className="sr-only" aria-live="polite">
        {reorder.announcement}
      </p>

      {/* Grid 153:1129: 3 columns of 212, gaps 20 (rows) / 17 (columns). */}
      {gallery.length + pending.length > 0 ? (
        <div
          ref={gridRef}
          data-slot="experience-gallery-grid"
          className="relative flex flex-wrap content-start gap-x-[17px] gap-y-5"
        >
          {gallery.map((photo, index) => {
            const isPointerDragged = reorder.pointerId === photo.id;
            return (
              <div key={photo.id} ref={reorder.register(photo.id)} data-slot="gallery-slot">
                {isPointerDragged ? (
                  <div
                    data-slot="experience-gallery-drop"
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
                    onCaptionChange={(caption) =>
                      onChange(gallery.map((p) => (p.id === photo.id ? { ...p, caption } : p)))
                    }
                    onReplace={() => {
                      replaceTarget.current = { photoId: photo.id };
                      replaceRef.current?.click();
                    }}
                    onDelete={() => onChange(gallery.filter((p) => p.id !== photo.id))}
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
                onRetry={() => retry(tile)}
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

      <p className="text-caption leading-4 text-muted-foreground">
        Captions appear under each photo in the lightbox and are read by screen readers. Hover a
        photo to replace or delete it.
      </p>
    </EditorCard>
  );
}
