// client: meta fields with counters and the share preview with Replace image (EXP-039, OD-114)
"use client";

import Image from "next/image";
import { useRef } from "react";
import { Button } from "@/shared/ui/button";
import { Input } from "@/shared/ui/input";
import { Textarea } from "@/shared/ui/textarea";
import { formatMonth } from "../../lib/period";
import { metaTitlePlaceholder } from "../../lib/admin";
import { EXPERIENCE_LIMITS } from "../../schemas/experience";
import type { EditorFields } from "./basics-card";
import { EditorCard } from "./editor-card";

/** Search & sharing card `2093:16885` (EXP-039). */
export function SharingCard({
  value,
  update,
  errors,
  validate,
  siteHost,
  ownerName,
  ogImageUrl,
  uploading,
  disabled,
  onPickImage,
}: EditorFields & {
  siteHost: string;
  ownerName: string;
  ogImageUrl: string | null;
  uploading: boolean;
  disabled: boolean;
  onPickImage: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const placeholder = metaTitlePlaceholder(value.role, value.company, ownerName);
  const shownTitle =
    value.metaTitle.trim() || [value.role, value.company].filter(Boolean).join(" at ");
  const year = value.startMonth ? formatMonth(value.startMonth).split(" ")[1] : null;
  const end =
    value.isCurrent || !value.endMonth ? "Present" : formatMonth(value.endMonth).split(" ")[1];
  return (
    <EditorCard slot="experience-sharing-card" title="Search & sharing">
      {/* Two columns 2093:16899: fields (gap 18) and the 260px share card, gap 24. */}
      <div className="flex items-start gap-space-6">
        <div className="flex min-w-px flex-1 flex-col gap-[18px]">
          <Input
            label="Meta title"
            value={value.metaTitle}
            placeholder={placeholder}
            error={errors.metaTitle}
            counter={`${value.metaTitle.length} / ${EXPERIENCE_LIMITS.metaTitle}`}
            helper="Shown as the blue link in Google. Aim for under 60."
            onChange={(e) => update({ metaTitle: e.target.value })}
            onBlur={() => validate("metaTitle")}
          />
          <Textarea
            label="Meta description"
            value={value.metaDescription}
            placeholder={value.summary || undefined}
            error={errors.metaDescription}
            counter={`${value.metaDescription.length} / ${EXPERIENCE_LIMITS.metaDescription}`}
            helper="Leave empty to use the summary."
            onChange={(e) => update({ metaDescription: e.target.value })}
            onBlur={() => validate("metaDescription")}
          />
        </div>
        <div data-slot="experience-share" className="flex w-[260px] shrink-0 flex-col gap-space-2">
          <span className="text-label-small leading-[18px] text-foreground">OG image</span>
          <div
            data-testid="experience-og-card"
            className="flex flex-col overflow-hidden rounded-lg border border-border"
          >
            {/* OG Image 2095:17287: 150 high, `app-background`, padding 16, text bottom-aligned. */}
            <div
              data-slot="experience-og-image"
              className="relative flex h-[150px] flex-col justify-end gap-space-0-5 overflow-hidden bg-app-background p-space-4"
            >
              {ogImageUrl ? (
                <Image
                  src={ogImageUrl}
                  alt=""
                  fill
                  unoptimized
                  sizes="258px"
                  className="object-cover"
                />
              ) : (
                <>
                  <span className="truncate text-heading-h3 text-foreground">
                    {value.role || "Role"}
                  </span>
                  <span className="truncate text-caption leading-4 text-muted-foreground">
                    {[value.company, year ? `${year} – ${end}` : null].filter(Boolean).join(" · ")}
                  </span>
                </>
              )}
            </div>
            <div className="flex flex-col gap-space-0-5 bg-surface-subtle px-space-3 pt-space-2-5 pb-space-3">
              <span className="truncate text-caption leading-4 text-muted-foreground">
                {`${siteHost}/experience`.toUpperCase()}
              </span>
              <span className="truncate text-label-small leading-[18px] text-foreground">
                {shownTitle || "Untitled role"}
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
                if (file) onPickImage(file);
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
