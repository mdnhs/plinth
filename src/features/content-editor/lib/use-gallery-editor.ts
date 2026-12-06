// client: upload queue, retries and photo edits of the gallery, shared by the desktop card and the mobile gallery
"use client";

import { useCallback, useEffect, useRef, useState, type InputHTMLAttributes } from "react";
import type { GalleryItemRow } from "@/server/db/schema";
import { toast } from "@/shared/ui/toast";
import { PHOTO_UPLOAD_RULE, precheckImage, type UploadResult, type UploadRule } from "./upload";

/** The gallery limit of the Figma copy ("max 20 photos", EXP-037) unless a feature sets its own. */
export const GALLERY_MAX = 20;

export type PendingTile = {
  id: string;
  file: File;
  status: "uploading" | "error";
  progress: number;
  /** Error: the caption field reason; `retryPicks` is true when retrying needs another file (size/type, OD-107). */
  message?: string;
  retryPicks?: boolean;
};

export type GalleryEditorOptions = {
  gallery: GalleryItemRow[];
  /**
   * Applies a change to the latest gallery (a functional update: uploads finish at any time, several in one tick,
   * and must not overwrite each other or edits made meanwhile).
   */
  onChange: (update: (gallery: GalleryItemRow[]) => GalleryItemRow[]) => void;
  disabled: boolean;
  /** Most photos (default `GALLERY_MAX`). */
  max?: number;
  /** Largest photo file, checked before upload (default 5 MB, `PHOTO_UPLOAD_RULE`). */
  maxBytes?: number;
  /** Presign, PUT and process one photo (the feature's media route). */
  upload: (file: File, onProgress: (ratio: number) => void) => Promise<UploadResult>;
  /** Storage turned out not to be configured (409 from presign or process). */
  onStorageMissing: () => void;
};

const newId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

/**
 * The gallery's data logic (EXP-037, EXP-038, EXP-053), one instance per editor: the upload queue (Uploading and
 * Error tiles), the photo limit (`max`), Retry (re-upload, or the picker for a size/type error, OD-107), Replace,
 * caption edits, delete and make-cover. The desktop card and the mobile gallery render it; the editor renders the
 * one hidden replacement input (`replaceInputProps`).
 */
export function useGalleryEditor({
  gallery,
  onChange,
  disabled,
  max = GALLERY_MAX,
  maxBytes = PHOTO_UPLOAD_RULE.maxBytes,
  upload,
  onStorageMissing,
}: GalleryEditorOptions) {
  const rule: UploadRule = { ...PHOTO_UPLOAD_RULE, maxBytes };
  const [pending, setPending] = useState<PendingTile[]>([]);
  const replaceRef = useRef<HTMLInputElement>(null);
  const replaceTarget = useRef<{ photoId?: string; tileId?: string } | null>(null);
  const galleryRef = useRef(gallery);
  useEffect(() => {
    galleryRef.current = gallery;
  }, [gallery]);

  const runUpload = useCallback(
    async (tile: PendingTile, replacePhotoId?: string) => {
      const result = await upload(tile.file, (ratio) =>
        setPending((list) => list.map((t) => (t.id === tile.id ? { ...t, progress: ratio } : t))),
      );
      if (result.ok) {
        setPending((list) => list.filter((t) => t.id !== tile.id));
        const photo = (caption: string): GalleryItemRow => ({
          id: replacePhotoId ?? tile.id,
          key: result.image.key,
          variants: result.image.variants,
          width: result.image.width,
          height: result.image.height,
          caption,
        });
        onChange((current) =>
          replacePhotoId
            ? current.map((p) => (p.id === replacePhotoId ? photo(p.caption) : p))
            : [...current, photo("")],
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
      max - galleryRef.current.length - pending.filter((t) => t.status === "uploading").length;
    if (room <= 0) {
      toast({
        type: "error",
        title: `You can add up to ${max} photos`,
        description: "Delete a photo to add another.",
      });
      return;
    }
    if (files.length > room) {
      toast({
        type: "error",
        title: `You can add up to ${max} photos`,
        description: `Only the first ${room} were added.`,
      });
    }
    for (const file of files.slice(0, room)) {
      const pre = precheckImage(file, rule);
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

  const replace = (photoId: string) => {
    replaceTarget.current = { photoId };
    replaceRef.current?.click();
  };

  const onReplacePicked = (file: File) => {
    const target = replaceTarget.current;
    replaceTarget.current = null;
    if (!target) return;
    const pre = precheckImage(file, rule);
    const id = target.tileId ?? newId();
    const tile: PendingTile = pre
      ? { id, file, status: "error", progress: 0, message: pre.message, retryPicks: true }
      : { id, file, status: "uploading", progress: 0 };
    setPending((list) =>
      target.tileId ? list.map((t) => (t.id === id ? tile : t)) : [...list, tile],
    );
    if (!pre) void runUpload(tile, target.photoId);
  };

  const setCaption = (photoId: string, caption: string) =>
    onChange((list) => list.map((p) => (p.id === photoId ? { ...p, caption } : p)));
  const remove = (photoId: string) => onChange((list) => list.filter((p) => p.id !== photoId));
  /** "Make it the cover" (`2062:13710` hint, OD-121): the photo moves to position 1. */
  const makeCover = (photoId: string) =>
    onChange((list) => {
      const photo = list.find((p) => p.id === photoId);
      return photo ? [photo, ...list.filter((p) => p.id !== photoId)] : list;
    });
  /** Removes an Error tile (the file is not uploaded). */
  const dismiss = (tileId: string) => setPending((list) => list.filter((t) => t.id !== tileId));

  const replaceInputProps: InputHTMLAttributes<HTMLInputElement> & {
    ref: typeof replaceRef;
  } = {
    ref: replaceRef,
    type: "file",
    accept: "image/jpeg,image/png,image/webp",
    className: "sr-only",
    "aria-hidden": true,
    "aria-label": "Choose a replacement photo",
    tabIndex: -1,
    disabled,
    onChange: (e) => {
      const file = e.target.files?.[0];
      e.target.value = "";
      if (file) onReplacePicked(file);
    },
  };

  const uploading = pending.filter((t) => t.status === "uploading").length;
  return {
    pending,
    max,
    maxBytes,
    /** Photos plus uploads in flight, for the `N / max` counters. */
    count: gallery.length + uploading,
    addFiles,
    retry,
    replace,
    setCaption,
    remove,
    makeCover,
    dismiss,
    replaceInputProps,
  };
}

export type GalleryEditor = ReturnType<typeof useGalleryEditor>;
