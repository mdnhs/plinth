// client: drag-and-drop, paste and the file picker of the cover image (BLG-037, OD-204)
"use client";

import Link from "next/link";
import { useId, useRef, useState, type ClipboardEvent, type DragEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";

export type CoverDropProps = {
  /** The cover preview (`-w960`), or null without a cover. */
  url: string | null;
  alt: string;
  altError?: string;
  onAltChange: (alt: string) => void;
  onAltBlur: () => void;
  uploading: boolean;
  error: string | null;
  /** Storage not configured or offline. */
  disabled: boolean;
  storageMissing: boolean;
  /** A file to upload (dropped, picked or pasted). */
  onFile: (file: File) => void;
  /** A pasted `https:` image link, fetched by the browser and uploaded (never hot-linked). */
  onUrl: (url: string) => void;
  onRemove: () => void;
};

const ACCEPT = "image/jpeg,image/png,image/webp";

/**
 * Cover drop `98:3499` (BLG-037): 120 high, dashed 1px `border-strong`, `surface-subtle`, radius xl, the 20px image
 * icon and "Add a cover image (optional) — drop a file or paste a link" (Body/Small `foreground-secondary`). A drop,
 * a click (file picker) or a paste uploads; after upload the preview with Alt text, Replace and Remove.
 */
export function CoverDrop({
  url,
  alt,
  altError,
  onAltChange,
  onAltBlur,
  uploading,
  error,
  disabled,
  storageMissing,
  onFile,
  onUrl,
  onRemove,
}: CoverDropProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  const fromTransfer = (data: DataTransfer | null) => {
    const file = [...(data?.files ?? [])].find((f) => f.type.startsWith("image/"));
    if (file) {
      onFile(file);
      return true;
    }
    const text = data?.getData("text/uri-list") || data?.getData("text/plain") || "";
    if (/^https?:\/\//i.test(text.trim())) {
      onUrl(text.trim());
      return true;
    }
    return false;
  };

  const onDrop = (event: DragEvent<HTMLElement>) => {
    event.preventDefault();
    setOver(false);
    if (!disabled) fromTransfer(event.dataTransfer);
  };
  const onPaste = (event: ClipboardEvent<HTMLElement>) => {
    if (disabled) return;
    if (fromTransfer(event.clipboardData)) event.preventDefault();
  };

  const picker = (
    <input
      ref={input}
      id={`${id}-file`}
      type="file"
      accept={ACCEPT}
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onFile(file);
        e.target.value = "";
      }}
    />
  );

  if (url) {
    return (
      <div data-slot="blog-cover" className="flex w-full flex-col gap-space-3">
        <div className="relative h-[240px] w-full overflow-hidden rounded-xl border border-border bg-muted">
          {/* eslint-disable-next-line @next/next/no-img-element -- the bucket's own URL, shown as uploaded */}
          <img src={url} alt="" className="size-full object-cover" />
        </div>
        <div className="flex items-end gap-space-2">
          <div className="min-w-px flex-1">
            <Input
              label="Alt text"
              value={alt}
              placeholder="Describe the image for screen readers"
              error={altError}
              onChange={(e) => onAltChange(e.target.value)}
              onBlur={onAltBlur}
            />
          </div>
          <Button
            variant="outline"
            leadingIcon="upload-04"
            disabled={disabled || uploading}
            onClick={() => input.current?.click()}
          >
            {uploading ? "Uploading…" : "Replace"}
          </Button>
          <Button variant="outline" leadingIcon="delete-02" onClick={onRemove} disabled={uploading}>
            Remove
          </Button>
        </div>
        {error ? (
          <p role="alert" className="text-caption text-destructive">
            {error}
          </p>
        ) : null}
        {picker}
      </div>
    );
  }

  return (
    <div data-slot="blog-cover-field" className="flex w-full flex-col gap-space-2">
      <button
        type="button"
        data-slot="blog-cover-drop"
        data-over={over || undefined}
        disabled={disabled || uploading}
        aria-describedby={error ? `${id}-error` : undefined}
        onClick={() => input.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          if (!disabled) setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={onDrop}
        onPaste={onPaste}
        className="flex h-[120px] w-full cursor-pointer items-center justify-center gap-space-2 overflow-hidden rounded-xl border border-dashed border-border-strong bg-surface-subtle text-body-small text-foreground-secondary outline-none hover:bg-muted focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 data-[over]:border-ring data-[over]:bg-muted"
      >
        <Icon name="image-01" size={20} />
        {uploading
          ? "Uploading the cover…"
          : "Add a cover image (optional) — drop a file or paste a link"}
      </button>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-caption text-destructive">
          {error}
        </p>
      ) : null}
      {storageMissing ? (
        <p
          data-slot="blog-storage-warning"
          className="flex items-center gap-space-2 text-caption text-warning-foreground"
        >
          <Icon name="alert-circle" size={14} />
          Storage isn&apos;t configured yet, so images can&apos;t be uploaded.
          <Link href="/admin/settings#storage" className="underline underline-offset-2">
            Configure Storage
          </Link>
        </p>
      ) : null}
      {picker}
    </div>
  );
}
