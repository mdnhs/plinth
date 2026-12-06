// client: controlled Basics fields, the current-role switch and the logo upload row (EXP-035, EXP-010)
"use client";

import { useId, useRef, useState, type DragEvent } from "react";
import { EditorCard, ToggleRow } from "@/features/content-editor/client";
import type { ExperienceSnapshotRow } from "@/server/db/schema";
import { Button } from "@/shared/ui/button";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { employmentTypes } from "../../schemas/experience";
import { LogoTile } from "./logo-tile";

export type EditorFields = {
  value: ExperienceSnapshotRow;
  update: (patch: Partial<ExperienceSnapshotRow>) => void;
  errors: Record<string, string>;
  /** Validates one field path on blur (EXP-043). */
  validate: (path: string) => void;
};

const EMPLOYMENT_LABELS: Record<(typeof employmentTypes)[number], string> = {
  "full-time": "Full-time",
  "part-time": "Part-time",
  contract: "Contract",
  freelance: "Freelance",
  internship: "Internship",
};

/** Native select drawn as the Input box with the 16px arrow-down-01 chevron (OD-97, `100:5213`). */
function SelectField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const id = useId();
  return (
    <div className="flex w-full flex-col gap-space-1-5" data-slot="input-field">
      <label htmlFor={id} className="text-label-small leading-[18px] text-foreground">
        {label}
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          data-slot="select"
          className="h-11 w-full cursor-pointer appearance-none rounded-md border border-input bg-background py-space-2-5 pr-9 pl-space-3 text-body-small text-foreground outline-none focus-visible:ring-focus"
        >
          {employmentTypes.map((type) => (
            <option key={type} value={type}>
              {EMPLOYMENT_LABELS[type]}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-[13px] flex -translate-y-1/2 text-muted-foreground"
        >
          <Icon name="arrow-down-01" size={16} />
        </span>
      </div>
    </div>
  );
}

export type LogoRowProps = {
  company: string;
  logoUrl: string | null;
  fileName: string | null;
  hasLogo: boolean;
  uploading: boolean;
  error: string | null;
  disabled: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
};

/** Company logo row `100:5222`: dashed `border`, radius lg, padding 14/16, gap 16; drop a file or Replace (OD-94). */
function LogoRow({
  company,
  logoUrl,
  fileName,
  hasLogo,
  uploading,
  error,
  disabled,
  onPick,
  onRemove,
}: LogoRowProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const messageId = useId();
  const onDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setOver(false);
    const file = event.dataTransfer.files?.[0];
    if (file && !disabled) onPick(file);
  };
  return (
    <div
      data-testid="experience-logo-row"
      data-slot="experience-logo-row"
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
      <LogoTile company={company} logoUrl={logoUrl} size={48} alt="Company logo" />
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span className="truncate text-label-small leading-[18px] text-foreground">
          {uploading ? "Uploading…" : (fileName ?? (hasLogo ? "Company logo" : "No logo yet"))}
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
            Square SVG or PNG, at least 128 × 128. Drop a file here or click Replace.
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
        accept="image/svg+xml,.svg,image/png,image/jpeg,image/webp"
        className="sr-only"
        aria-hidden="true"
        aria-label="Upload company logo"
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
        onClick={() => inputRef.current?.click()}
      >
        Replace
      </Button>
    </div>
  );
}

/** Basics card `100:5203` (EXP-035): Role, Company, Location, Employment type, Start/End month, current switch, logo. */
export function BasicsCard({
  value,
  update,
  errors,
  validate,
  logo,
}: EditorFields & { logo: Omit<LogoRowProps, "company"> }) {
  return (
    <EditorCard
      slotPrefix="experience"
      slot="experience-basics-card"
      title="Basics"
      description="Who you worked for and when."
    >
      {/* Below lg, Role, Company, the dates and the switch are in the mobile Basics card (109:4964). */}
      <div data-slot="experience-row" className="hidden grid-cols-2 gap-space-4 lg:grid">
        <Input
          label="Role"
          value={value.role}
          error={errors.role}
          onChange={(e) => update({ role: e.target.value })}
          onBlur={() => validate("role")}
        />
        <Input
          label="Company"
          value={value.company}
          error={errors.company}
          onChange={(e) => update({ company: e.target.value })}
          onBlur={() => validate("company")}
        />
      </div>
      <div data-slot="experience-row" className="grid grid-cols-1 gap-space-4 lg:grid-cols-2">
        <Input
          label="Location"
          leadingIcon="location-01"
          value={value.location}
          error={errors.location}
          onChange={(e) => update({ location: e.target.value })}
          onBlur={() => validate("location")}
        />
        <SelectField
          label="Employment type"
          value={value.employmentType}
          onChange={(v) => update({ employmentType: v as ExperienceSnapshotRow["employmentType"] })}
        />
      </div>
      <div
        data-slot="experience-row"
        className="hidden grid-cols-2 items-start gap-space-4 lg:grid"
      >
        <Input
          label="Start date"
          type="month"
          leadingIcon="calendar-03"
          value={value.startMonth ?? ""}
          error={errors.startMonth}
          onChange={(e) => update({ startMonth: e.target.value || null })}
          onBlur={() => validate("startMonth")}
          className="[&::-webkit-calendar-picker-indicator]:opacity-0"
        />
        {value.isCurrent ? (
          <Input
            label="End date"
            leadingIcon="calendar-03"
            value="Present"
            disabled
            readOnly
            helper="Turned off while you work here."
          />
        ) : (
          <Input
            label="End date"
            type="month"
            leadingIcon="calendar-03"
            value={value.endMonth ?? ""}
            error={errors.endMonth}
            onChange={(e) => update({ endMonth: e.target.value || null })}
            onBlur={() => validate("endMonth")}
            className="[&::-webkit-calendar-picker-indicator]:opacity-0"
          />
        )}
      </div>
      <div className="hidden lg:contents">
        <ToggleRow
          slotPrefix="experience"
          title="I currently work here"
          description="Shows “Present” in green and keeps this role at the top."
        >
          <Switch
            label="I currently work here"
            labelHidden
            checked={value.isCurrent}
            onCheckedChange={(checked) =>
              update(checked ? { isCurrent: true, endMonth: null } : { isCurrent: false })
            }
          />
        </ToggleRow>
      </div>
      <LogoRow company={value.company} {...logo} />
    </EditorCard>
  );
}
