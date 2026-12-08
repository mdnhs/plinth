// client: the logo row tracks a file dragged over it and opens the hidden file input (EXP-010, OD-94)
"use client";

import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { LogoTile, type LogoTileShape } from "./logo-tile";

export type LogoFieldProps = {
  /** What the logo is, e.g. "Company logo": the name shown once a logo is stored and the file input's label. */
  label: string;
  /** The organisation name whose initials fill the tile without a logo. */
  name: string;
  logoUrl: string | null;
  hasLogo: boolean;
  fileName: string | null;
  uploading: boolean;
  disabled: boolean;
  /** The muted line under the name (replaced by `error`). */
  helper: string;
  error: string | null;
  /** `data-testid` and `data-slot` of the row. */
  testId: string;
  /** The tile image's alt text; defaults to `label`. */
  alt?: string;
  /** Shown in the tile instead of the initials of `name` when there is no logo (a monogram, TEC-040). */
  fallback?: ReactNode;
  /** The pick button's label while there is no logo (default "Replace", as drawn in `100:5222`). */
  uploadLabel?: string;
  /** The tile shape: `square` (default, a logo) or `circle` (a person's photo, TST-035). */
  shape?: LogoTileShape;
  /** The line shown while nothing is stored (default "No logo yet"; "No photo yet" for a person, TST-035). */
  emptyLabel?: string;
  /** The file input's accepted types (default: SVG and the rasters; a photo row takes rasters only, TST-010). */
  accept?: string;
  /** Shown instead of the tile while there is no picture (the initials Avatar of a person, TST-035). */
  placeholder?: ReactNode;
  onFile: (file: File) => void;
  onRemove: () => void;
};

/**
 * The organisation logo row (Experience `100:5222`): dashed `border`, radius lg, padding 14/16, gap 16; 48px logo or
 * initials tile, the file name, the helper or the error, Remove and Replace; dropping a file on the row picks it (OD-94).
 */
export function LogoField({
  label,
  name,
  logoUrl,
  hasLogo,
  fileName,
  uploading,
  disabled,
  helper,
  error,
  testId,
  alt = label,
  fallback,
  uploadLabel = "Replace",
  shape = "square",
  emptyLabel = "No logo yet",
  accept = "image/svg+xml,.svg,image/png,image/jpeg,image/webp",
  placeholder,
  onFile,
  onRemove,
}: LogoFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const messageId = useId();
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !disabled) onFile(file);
  };
  return (
    <div
      data-testid={testId}
      data-slot={testId}
      data-over={over || undefined}
      onDragOver={(e) => {
        if (disabled) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={onDrop}
      className="flex flex-wrap items-center gap-space-4 rounded-lg border border-dashed border-border px-space-4 py-space-3-5 data-[over]:border-brand data-[over]:bg-brand-subtle lg:flex-nowrap"
    >
      {placeholder && !logoUrl ? (
        placeholder
      ) : (
        <LogoTile
          company={name}
          logoUrl={logoUrl}
          size={48}
          alt={alt}
          fallback={fallback}
          shape={shape}
        />
      )}
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span className="truncate text-label-small leading-[18px] text-foreground">
          {uploading ? "Uploading…" : (fileName ?? (hasLogo ? label : emptyLabel))}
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
            {helper}
          </span>
        )}
      </div>
      {hasLogo ? (
        <Button variant="ghost" onClick={onRemove} disabled={uploading}>
          Remove
        </Button>
      ) : null}
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        className="sr-only"
        aria-hidden="true"
        aria-label={`Upload ${label.toLowerCase()}`}
        aria-describedby={messageId}
        tabIndex={-1}
        disabled={disabled}
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
      <Button
        variant="outline"
        leadingIcon="upload-04"
        disabled={disabled || uploading}
        aria-describedby={messageId}
        data-testid={`${testId}-pick`}
        onClick={() => inputRef.current?.click()}
      >
        {hasLogo ? "Replace" : uploadLabel}
      </Button>
    </div>
  );
}
