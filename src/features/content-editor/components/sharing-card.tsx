// client: meta fields with counters and the share preview with Replace image (EXP-039, OD-114)
"use client";

import Image from "next/image";
import { useRef } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { EditorCard, type SlotPrefix } from "./editor-card";

export type SharingField = "metaTitle" | "metaDescription";

export type SharingCardProps = SlotPrefix & {
  metaTitle: string;
  metaDescription: string;
  /** The meta title placeholder (what is used when it is empty). */
  placeholderTitle: string;
  /** The meta description placeholder (the summary it falls back to). */
  placeholderDescription?: string;
  /** "Leave empty to use the summary." */
  descriptionHelper: string;
  limits: Record<SharingField, number>;
  errors: Partial<Record<SharingField, string>>;
  onChange: (patch: Partial<Record<SharingField, string>>) => void;
  onBlur: (field: SharingField) => void;
  /**
   * The share card: `host` (the page URL without a scheme, shown uppercase), the shown `title`, the uploaded
   * `imageUrl`, and without an image the generated look's `fallbackTitle` and `fallbackMeta` lines.
   */
  ogPreview: {
    host: string;
    title: string;
    imageUrl: string | null;
    fallbackTitle: string;
    fallbackMeta: string;
  };
  uploading: boolean;
  disabled: boolean;
  onReplaceImage: (file: File) => void;
};

/** Search & sharing card `2093:16885` (EXP-039): meta title and description, the OG image card and Replace image. */
export function SharingCard({
  slotPrefix,
  metaTitle,
  metaDescription,
  placeholderTitle,
  placeholderDescription,
  descriptionHelper,
  limits,
  errors,
  onChange,
  onBlur,
  ogPreview,
  uploading,
  disabled,
  onReplaceImage,
}: SharingCardProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  return (
    <EditorCard
      slotPrefix={slotPrefix}
      slot={`${slotPrefix}-sharing-card`}
      title="Search & sharing"
    >
      {/* Two columns 2093:16899: fields (gap 18) and the 260px share card, gap 24. */}
      <div className="flex items-start gap-space-6">
        <div className="flex min-w-px flex-1 flex-col gap-[18px]">
          <Input
            label="Meta title"
            value={metaTitle}
            placeholder={placeholderTitle}
            error={errors.metaTitle}
            counter={`${metaTitle.length} / ${limits.metaTitle}`}
            helper="Shown as the blue link in Google. Aim for under 60."
            onChange={(e) => onChange({ metaTitle: e.target.value })}
            onBlur={() => onBlur("metaTitle")}
          />
          <Textarea
            label="Meta description"
            value={metaDescription}
            placeholder={placeholderDescription || undefined}
            error={errors.metaDescription}
            counter={`${metaDescription.length} / ${limits.metaDescription}`}
            helper={descriptionHelper}
            onChange={(e) => onChange({ metaDescription: e.target.value })}
            onBlur={() => onBlur("metaDescription")}
          />
        </div>
        <div
          data-slot={`${slotPrefix}-share`}
          className="flex w-[260px] shrink-0 flex-col gap-space-2"
        >
          <span className="text-label-small leading-[18px] text-foreground">OG image</span>
          <div
            data-testid={`${slotPrefix}-og-card`}
            className="flex flex-col overflow-hidden rounded-lg border border-border"
          >
            {/* OG Image 2095:17287: 150 high, `app-background`, padding 16, text bottom-aligned. */}
            <div
              data-slot={`${slotPrefix}-og-image`}
              className="relative flex h-[150px] flex-col justify-end gap-space-0-5 overflow-hidden bg-app-background p-space-4"
            >
              {ogPreview.imageUrl ? (
                <Image
                  src={ogPreview.imageUrl}
                  alt=""
                  fill
                  unoptimized
                  sizes="258px"
                  className="object-cover"
                />
              ) : (
                <>
                  <span className="truncate text-heading-h3 text-foreground">
                    {ogPreview.fallbackTitle}
                  </span>
                  <span className="truncate text-caption leading-4 text-muted-foreground">
                    {ogPreview.fallbackMeta}
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-col gap-space-0-5 bg-surface-subtle px-space-3 pt-space-2-5 pb-space-3">
              <span className="truncate text-caption leading-4 text-muted-foreground">
                {ogPreview.host.toUpperCase()}
              </span>
              <span className="truncate text-label-small leading-[18px] text-foreground">
                {ogPreview.title}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-space-2">
            <input
              ref={inputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="sr-only"
              aria-hidden="true"
              aria-label="Upload share image"
              tabIndex={-1}
              disabled={disabled}
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) onReplaceImage(file);
              }}
            />
            <Button
              variant="outline"
              className="w-[147px]"
              leadingIcon="upload-04"
              disabled={disabled || uploading}
              onClick={() => inputRef.current?.click()}
            >
              {uploading ? "Uploading…" : "Replace image"}
            </Button>
            <span className="text-caption leading-4 text-muted-foreground">1200 × 630</span>
          </div>
        </div>
      </div>
    </EditorCard>
  );
}
