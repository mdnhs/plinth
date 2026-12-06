// client: the cover upload row takes a dropped or picked file (PRJ-038, PRJ-010)
"use client";

import Image from "next/image";
import { useId, useRef, useState, type DragEvent } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";

export type CoverFieldProps = {
  url: string | null;
  fileName: string | null;
  hasCover: boolean;
  uploading: boolean;
  error: string | null;
  /** A blocking check failed (no cover on publish): Replace is marked invalid so the error focus reaches it. */
  invalid?: boolean;
  disabled: boolean;
  /** The mobile Basics row (PRJ-052): Remove and Replace wrap below, 44px high. */
  compact?: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
};

/**
 * Cover image row `163:6758` (PRJ-038): dashed 1px `border`, radius lg, padding 14/16, gap 16; the 96x64 thumbnail
 * (radius 8, 1px `border`), the file name and helper, Remove and Replace. Dropping a file on the row uploads it.
 */
export function CoverField({
  url,
  fileName,
  hasCover,
  uploading,
  error,
  invalid = false,
  compact = false,
  disabled,
  onPick,
  onRemove,
}: CoverFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const messageId = useId();
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !disabled) onPick(file);
  };
  const actions = (
    <>
      {hasCover ? (
        <Button
          variant="ghost"
          onClick={onRemove}
          disabled={uploading}
          className={compact ? "min-h-11" : undefined}
        >
          Remove
        </Button>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-hidden="true"
        aria-label="Upload cover image"
        aria-describedby={messageId}
        tabIndex={-1}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onPick(file);
        }}
      />
      <Button
        variant="outline"
        leadingIcon="upload-04"
        disabled={disabled || uploading}
        aria-describedby={messageId}
        aria-invalid={invalid || undefined}
        className={compact ? "min-h-11" : undefined}
        onClick={() => inputRef.current?.click()}
      >
        Replace
      </Button>
    </>
  );
  return (
    <div
      data-testid="project-cover-row"
      data-slot="project-cover-row"
      data-over={over || undefined}
      onDragOver={(e) => {
        if (disabled) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className={`flex items-center gap-space-4 rounded-lg border border-dashed border-border px-space-4 py-space-3-5 data-[over]:border-brand data-[over]:bg-brand-subtle ${compact ? "flex-wrap" : ""}`}
    >
      <span
        data-slot="project-cover-thumb"
        className="relative flex h-16 w-24 shrink-0 items-center justify-center overflow-hidden rounded-[8px] border border-border bg-muted text-muted-foreground"
      >
        {url ? (
          <Image
            src={url}
            alt="Cover image"
            width={96}
            height={64}
            unoptimized
            className="size-full object-cover"
          />
        ) : (
          <Icon name="image-01" size={18} />
        )}
      </span>
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span className="truncate text-label-small leading-[18px] text-foreground">
          {uploading ? "Uploading…" : (fileName ?? (hasCover ? "Cover image" : "No cover yet"))}
        </span>
        {error ? (
          <span
            id={messageId}
            role="alert"
            className="flex items-center gap-space-1-5 text-caption leading-4 text-destructive"
          >
            <Icon name="alert-circle" size={14} className="shrink-0" />
            {error}
          </span>
        ) : (
          <span id={messageId} className="text-caption leading-4 text-muted-foreground">
            Cover for the case study and the project card. 3:2, at least 1600 px wide. Drop a file
            here or click Replace.
          </span>
        )}
      </div>
      {compact ? (
        // Mobile (PRJ-052): the buttons wrap under the thumbnail and text, 44px high (touch targets).
        <div data-slot="project-cover-actions" className="flex w-full justify-end gap-space-2">
          {actions}
        </div>
      ) : (
        actions
      )}
    </div>
  );
}
