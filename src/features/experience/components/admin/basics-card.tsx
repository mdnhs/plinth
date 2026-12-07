// client: controlled Basics fields, the current-role switch and the logo upload row (EXP-035, EXP-010)
"use client";

import { EditorCard, LogoField, SelectField, ToggleRow } from "@/features/content-editor/client";
import type { ExperienceSnapshotRow } from "@/server/db/schema";
import { Input } from "@/shared/ui/input";
import { Switch } from "@/shared/ui/switch";
import { employmentTypes } from "../../schemas/experience";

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

const EMPLOYMENT_OPTIONS = employmentTypes.map((type) => ({
  value: type,
  label: EMPLOYMENT_LABELS[type],
}));

/** The company logo row props (`100:5222`, OD-94); the shared `LogoField` with the Experience label and helper. */
export type BasicsLogoProps = {
  logoUrl: string | null;
  fileName: string | null;
  hasLogo: boolean;
  uploading: boolean;
  error: string | null;
  disabled: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
};

/** Basics card `100:5203` (EXP-035): Role, Company, Location, Employment type, Start/End month, current switch, logo. */
export function BasicsCard({
  value,
  update,
  errors,
  validate,
  logo,
}: EditorFields & { logo: BasicsLogoProps }) {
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
          options={EMPLOYMENT_OPTIONS}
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
      <LogoField
        label="Company logo"
        name={value.company}
        logoUrl={logo.logoUrl}
        hasLogo={logo.hasLogo}
        fileName={logo.fileName}
        uploading={logo.uploading}
        disabled={logo.disabled}
        helper="Square SVG or PNG, at least 128 × 128. Drop a file here or click Replace."
        error={logo.error}
        testId="experience-logo-row"
        onFile={logo.onPick}
        onRemove={logo.onRemove}
      />
    </EditorCard>
  );
}
