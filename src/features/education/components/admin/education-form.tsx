// client: the sheet's controlled fields (segmented type, inputs, year selects, logo row, switch) (EDU-034, EDU-035)
"use client";

import Link from "next/link";
import { useId } from "react";
import { LogoField, SelectField } from "@/features/content-editor/client";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { FieldMessage } from "@/shared/ui/input/field-message";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { Switch } from "@/shared/ui/switch";
import {
  TYPE_OPTIONS,
  degreeLabel,
  endYearOptions,
  startYearOptions,
  type EducationForm as EducationFormValue,
} from "../../lib/admin";
import type { EducationType } from "../../schemas/education";

export type EducationLogoState = {
  logoUrl: string | null;
  fileName: string | null;
  uploading: boolean;
  error: string | null;
  /** Upload/Replace off: storage not configured or offline (EDU-012). */
  disabled: boolean;
  /** Storage is not configured: the inline alert links the settings (EDU-012). */
  storageMissing: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
};

export type EducationFormProps = {
  value: EducationFormValue;
  onChange: (patch: Partial<EducationFormValue>) => void;
  /** Validates one field on blur (EDU-036). */
  onBlurField: (field: keyof EducationFormValue) => void;
  errors: Record<string, string>;
  logo: EducationLogoState;
  now?: Date;
};

const yearValue = (value: string): number | null => (value ? Number(value) : null);

/**
 * The sheet body `97:3195` (gap 18): Type `97:3196` (Label/Small over the 40px Segmented control `116:5439`),
 * Degree `97:3205` (label follows the type, OD-162), Institution `97:3218`, the Institution logo row (OD-159, the
 * Experience `100:5222` look), Location `97:3231` (16px location-01), Years `97:3246` (two selects, gap 12),
 * Result (optional) `97:3273` with its helper, Show on site `97:3286` (Label/Small and Caption, gap 2; switch).
 */
export function EducationForm({
  value,
  onChange,
  onBlurField,
  errors,
  logo,
  now,
}: EducationFormProps) {
  const id = useId();
  const startMessage = `${id}-start-message`;
  const endMessage = `${id}-end-message`;
  const showHelperId = `${id}-show-helper`;
  return (
    <>
      <div data-slot="education-field-type" className="flex flex-col gap-space-1-5">
        <span className="text-label-small leading-[18px] text-foreground">Type</span>
        <SegmentedControl
          label="Type"
          options={TYPE_OPTIONS}
          value={value.type}
          onValueChange={(type) => onChange({ type: type as EducationType })}
        />
      </div>
      <div data-slot="education-field-degree">
        <Input
          label={degreeLabel(value.type)}
          name="degree"
          value={value.degree}
          error={errors.degree}
          autoComplete="off"
          onChange={(e) => onChange({ degree: e.target.value })}
          onBlur={() => onBlurField("degree")}
        />
      </div>
      <div data-slot="education-field-institution">
        <Input
          label="Institution"
          name="institution"
          value={value.institution}
          error={errors.institution}
          autoComplete="off"
          onChange={(e) => onChange({ institution: e.target.value })}
          onBlur={() => onBlurField("institution")}
        />
      </div>
      <div data-slot="education-field-logo" className="flex flex-col gap-space-2">
        <LogoField
          label="Institution logo"
          name={value.institution}
          logoUrl={logo.logoUrl}
          hasLogo={Boolean(value.logoKey)}
          fileName={logo.fileName}
          uploading={logo.uploading}
          disabled={logo.disabled}
          helper="Square SVG or PNG, at least 128 × 128. Drop a file here or click Replace."
          error={logo.error}
          testId="education-logo-row"
          onFile={logo.onPick}
          onRemove={logo.onRemove}
        />
        {logo.storageMissing ? (
          <div
            role="status"
            data-slot="education-storage-alert"
            className="flex flex-wrap items-center justify-between gap-space-2 rounded-lg border border-warning-border bg-warning-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-warning-foreground"
          >
            <span className="flex items-center gap-space-2">
              <Icon name="alert-circle" size={16} className="shrink-0" />
              Storage isn&apos;t configured yet. Configure Cloudflare R2 to upload a logo.
            </span>
            <Link
              href="/admin/settings#storage"
              className="rounded-xs font-semibold underline underline-offset-4 outline-none focus-visible:ring-focus"
            >
              Configure Storage
            </Link>
          </div>
        ) : null}
      </div>
      <div data-slot="education-field-location">
        <Input
          label="Location"
          name="location"
          leadingIcon="location-01"
          value={value.location}
          error={errors.location}
          autoComplete="off"
          onChange={(e) => onChange({ location: e.target.value })}
          onBlur={() => onBlurField("location")}
        />
      </div>
      <div
        data-slot="education-field-years"
        // Side by side at every width (EDU-051); gap 10 below lg as the mobile dates `109:4993`, 12 as `97:3246`.
        className="grid grid-cols-2 gap-space-2-5 lg:gap-space-3"
      >
        <SelectField
          label="Start year"
          value={value.startYear === null ? "" : String(value.startYear)}
          options={startYearOptions(now)}
          invalid={Boolean(errors.startYear)}
          describedBy={errors.startYear ? startMessage : undefined}
          onChange={(v) => onChange({ startYear: yearValue(v) })}
          onBlur={() => onBlurField("startYear")}
        >
          <FieldMessage id={startMessage} slot="education-start-year" error={errors.startYear} />
        </SelectField>
        <SelectField
          label="End year"
          value={value.endYear === null ? "" : String(value.endYear)}
          options={endYearOptions(value.startYear, value.endYear, now)}
          invalid={Boolean(errors.endYear)}
          describedBy={errors.endYear ? endMessage : undefined}
          onChange={(v) => onChange({ endYear: yearValue(v) })}
          onBlur={() => onBlurField("endYear")}
        >
          <FieldMessage id={endMessage} slot="education-end-year" error={errors.endYear} />
        </SelectField>
      </div>
      <div data-slot="education-field-result">
        <Input
          label="Result (optional)"
          name="result"
          helper="Leave empty to hide it on the site."
          value={value.result}
          error={errors.result}
          autoComplete="off"
          onChange={(e) => onChange({ result: e.target.value })}
          onBlur={() => onBlurField("result")}
        />
      </div>
      <div data-slot="education-field-show" className="flex items-center gap-space-3">
        <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
          <span className="text-label-small leading-[18px] text-foreground" aria-hidden="true">
            Show on site
          </span>
          <span id={showHelperId} className="text-caption leading-4 text-muted-foreground">
            Hidden entries stay here as drafts.
          </span>
        </div>
        <Switch
          label="Show on site"
          labelHidden
          // A 44px touch target without changing the drawn 36x20 switch (EDU-051).
          expandedTouchTarget
          checked={value.visible}
          describedBy={showHelperId}
          onCheckedChange={(visible) => onChange({ visible })}
        />
      </div>
    </>
  );
}
