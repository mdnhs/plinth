// client: the sheet's controlled fields (quote with its counter, inputs, photo row, initials, switch) (TST-034, TST-035)
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useId, type MouseEvent } from "react";
import { selectDirtyTotal, useUnsavedChanges } from "@/features/admin-shell/client";
import { LogoField } from "@/features/content-editor/client";
import { Avatar, type AvatarTint } from "@/shared/ui/avatar";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { Textarea } from "@/shared/ui/textarea";
import {
  quoteCount,
  quoteCounterAnnouncement,
  type TestimonialForm as TestimonialFormValue,
} from "../../lib/admin";
import { initialsFor } from "../../lib/format";
import { TESTIMONIAL_LIMITS } from "../../schemas/testimonials";

export type TestimonialPhotoState = {
  photoUrl: string | null;
  fileName: string | null;
  uploading: boolean;
  error: string | null;
  /** Upload/Replace off: storage not configured or offline (TST-012). */
  disabled: boolean;
  /** Storage is not configured: the inline warning links the settings (TST-012). */
  storageMissing: boolean;
  /** The initials fill of the person's avatar (its display index, TST-009). */
  tint: AvatarTint;
  onPick: (file: File) => void;
  onRemove: () => void;
};

export type TestimonialFormProps = {
  value: TestimonialFormValue;
  onChange: (patch: Partial<TestimonialFormValue>) => void;
  /** Validates one field on blur (TST-036). */
  onBlurField: (field: keyof TestimonialFormValue) => void;
  errors: Record<string, string>;
  photo: TestimonialPhotoState;
};

const PHOTO_TYPES = "image/png,image/jpeg,image/webp";

/**
 * The sheet body (undrawn, OD-231: the Education `97:3195` look, gap 18): Quote (Textarea, 4 rows, counter "N / 400"
 * announced politely only from 360 and at the limit), Name, Role, Company, Photo (the shared `LogoField` in its
 * circle shape, the initials Avatar without a photo), Initials (the derived value as placeholder) and Show on site.
 */
export function TestimonialForm({
  value,
  onChange,
  onBlurField,
  errors,
  photo,
}: TestimonialFormProps) {
  const id = useId();
  const countId = `${id}-quote-count`;
  const showHelperId = `${id}-show-helper`;
  const count = quoteCount(value.quote);
  const derived = initialsFor({ authorName: value.authorName, initials: "" });
  const router = useRouter();
  /**
   * Navigating away from a dirty sheet asks the leave dialog first (TST-038). A modified click (Ctrl/Cmd/Shift/Alt)
   * opens a new tab or window and leaves this page as it is; a middle click raises `auxclick`, never `click`.
   */
  const guardLeave = (event: MouseEvent<HTMLAnchorElement>) => {
    const href = event.currentTarget.getAttribute("href")!;
    const newTab =
      event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
    if (newTab || selectDirtyTotal(useUnsavedChanges.getState()) === 0) return;
    event.preventDefault();
    void useUnsavedChanges
      .getState()
      .confirmLeave()
      .then((discard) => {
        if (discard) router.push(href);
      });
  };
  return (
    <>
      <div data-slot="testimonial-field-quote">
        <Textarea
          label="Quote"
          name="quote"
          rows={4}
          value={value.quote}
          counter={`${count} / ${TESTIMONIAL_LIMITS.quote}`}
          helper="Two or three sentences read best. The site adds the quote marks."
          error={errors.quote}
          aria-describedby={countId}
          onChange={(e) => onChange({ quote: e.target.value })}
          onBlur={() => onBlurField("quote")}
        />
        <span id={countId} className="sr-only">
          {`${count} of ${TESTIMONIAL_LIMITS.quote} characters`}
        </span>
        <span className="sr-only" aria-live="polite" data-slot="testimonial-quote-live">
          {quoteCounterAnnouncement(count)}
        </span>
      </div>
      <div data-slot="testimonial-field-name">
        <Input
          label="Name"
          name="authorName"
          value={value.authorName}
          error={errors.authorName}
          autoComplete="off"
          onChange={(e) => onChange({ authorName: e.target.value })}
          onBlur={() => onBlurField("authorName")}
        />
      </div>
      <div data-slot="testimonial-field-role">
        <Input
          label="Role"
          name="authorRole"
          placeholder="e.g. Engineering Lead"
          value={value.authorRole}
          error={errors.authorRole}
          autoComplete="off"
          onChange={(e) => onChange({ authorRole: e.target.value })}
          onBlur={() => onBlurField("authorRole")}
        />
      </div>
      <div data-slot="testimonial-field-company">
        <Input
          label="Company"
          name="company"
          placeholder="e.g. Halcyon"
          value={value.company}
          error={errors.company}
          autoComplete="off"
          onChange={(e) => onChange({ company: e.target.value })}
          onBlur={() => onBlurField("company")}
        />
      </div>
      <div data-slot="testimonial-field-photo" className="flex flex-col gap-space-2">
        <LogoField
          label="Photo"
          name={value.authorName}
          logoUrl={photo.photoUrl}
          hasLogo={Boolean(value.avatarKey)}
          fileName={photo.fileName}
          uploading={photo.uploading}
          disabled={photo.disabled}
          helper="JPG, PNG or WebP, at least 80 × 80 px. Cropped to a circle."
          error={photo.error}
          testId="testimonial-photo-row"
          shape="circle"
          emptyLabel="No photo yet"
          uploadLabel="Upload"
          accept={PHOTO_TYPES}
          placeholder={
            // The name is in the Name field: the initials avatar is decoration here.
            <span aria-hidden="true" data-slot="testimonial-photo-initials" className="flex">
              <Avatar
                size={48}
                name={value.authorName}
                // As the Initials placeholder and the site (TST-009): the override, else first and last word.
                initials={initialsFor(value)}
                tint={photo.tint}
              />
            </span>
          }
          onFile={photo.onPick}
          onRemove={photo.onRemove}
        />
        {photo.storageMissing ? (
          <div
            role="status"
            data-slot="testimonial-storage-alert"
            className="flex flex-wrap items-center justify-between gap-space-2 rounded-lg border border-warning-border bg-warning-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-warning-foreground"
          >
            <span className="flex items-center gap-space-2">
              <Icon name="alert-circle" size={16} className="shrink-0" />
              Storage isn&apos;t configured yet. Configure Cloudflare R2 to upload a photo.
            </span>
            <Link
              href="/admin/settings#storage"
              onClick={guardLeave}
              className="rounded-xs font-semibold underline underline-offset-4 outline-none focus-visible:ring-focus"
            >
              Configure Storage
            </Link>
          </div>
        ) : null}
      </div>
      <div data-slot="testimonial-field-initials">
        <Input
          label="Initials"
          name="initials"
          value={value.initials}
          placeholder={derived}
          error={errors.initials}
          helper="Shown when there is no photo. Up to 3 characters."
          autoComplete="off"
          onChange={(e) => onChange({ initials: e.target.value })}
          onBlur={() => onBlurField("initials")}
        />
      </div>
      <div data-slot="testimonial-field-show" className="flex items-center gap-space-3">
        <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
          <span className="text-label-small leading-[18px] text-foreground" aria-hidden="true">
            Show on site
          </span>
          <span id={showHelperId} className="text-caption leading-4 text-muted-foreground">
            Hidden testimonials stay here as drafts.
          </span>
        </div>
        <Switch
          label="Show on site"
          labelHidden
          expandedTouchTarget
          checked={value.visible}
          describedBy={showHelperId}
          onCheckedChange={(visible) => onChange({ visible })}
        />
      </div>
    </>
  );
}
