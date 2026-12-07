// client: the sheet's controlled fields (name, group select, logo row, initials, switch) (TEC-039, TEC-040)
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { selectDirtyTotal, useUnsavedChanges } from "@/features/admin-shell/client";
import { useId } from "react";
import { LogoField, SelectField } from "@/features/content-editor/client";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { FieldMessage } from "@/shared/ui/input/field-message";
import { Switch } from "@/shared/ui/switch";
import type { TechnologyForm as TechnologyFormValue } from "../../lib/admin";
import { monogramFor } from "../../lib/format";

export type TechnologyLogoState = {
  logoUrl: string | null;
  fileName: string | null;
  uploading: boolean;
  error: string | null;
  /** Upload/Replace off: storage not configured or offline (TEC-014). */
  disabled: boolean;
  /** Storage is not configured: the inline alert links the storage settings (TEC-014). */
  storageMissing: boolean;
  onPick: (file: File) => void;
  onRemove: () => void;
};

export type TechnologyFormProps = {
  value: TechnologyFormValue;
  onChange: (patch: Partial<TechnologyFormValue>) => void;
  /** Validates one field on blur (TEC-041). */
  onBlurField: (field: keyof TechnologyFormValue) => void;
  errors: Record<string, string>;
  groups: readonly { id: string; name: string }[];
  logo: TechnologyLogoState;
};

/**
 * The sheet body (OD-179, undrawn: the Education sheet `97:3186` fields): Name, Group (the groups in order), Logo
 * (the shared `LogoField`, the Experience `100:5222` look, the monogram in the tile without a logo), Initials (helper
 * "Shown on the site when there is no logo. Up to 3 characters.", the derived monogram as placeholder) and Show on
 * site ("Hidden technologies stay here.").
 */
export function TechnologyForm({
  value,
  onChange,
  onBlurField,
  errors,
  groups,
  logo,
}: TechnologyFormProps) {
  const id = useId();
  const router = useRouter();
  const groupMessage = `${id}-group-message`;
  const showHelperId = `${id}-show-helper`;
  const derived = monogramFor({ name: value.name, monogram: "" });
  return (
    <>
      <div data-slot="tech-field-name">
        <Input
          label="Name"
          name="name"
          value={value.name}
          error={errors.name}
          autoComplete="off"
          onChange={(e) => onChange({ name: e.target.value })}
          onBlur={() => onBlurField("name")}
        />
      </div>
      <div data-slot="tech-field-group">
        <SelectField
          label="Group"
          value={value.groupId}
          options={groups.map((g) => ({ value: g.id, label: g.name }))}
          invalid={Boolean(errors.groupId)}
          describedBy={errors.groupId ? groupMessage : undefined}
          onChange={(groupId) => onChange({ groupId })}
          onBlur={() => onBlurField("groupId")}
        >
          <FieldMessage id={groupMessage} slot="tech-group-select" error={errors.groupId} />
        </SelectField>
      </div>
      <div data-slot="tech-field-logo" className="flex flex-col gap-space-2">
        <LogoField
          label="Logo"
          name={value.name}
          logoUrl={logo.logoUrl}
          hasLogo={Boolean(value.logoKey)}
          fileName={logo.fileName}
          uploading={logo.uploading}
          disabled={logo.disabled}
          helper="SVG, PNG, JPEG or WebP. Square works best; SVG is converted to PNG."
          error={logo.error}
          testId="tech-logo-row"
          fallback={monogramFor(value) || undefined}
          uploadLabel="Upload"
          onFile={logo.onPick}
          onRemove={logo.onRemove}
        />
        {logo.storageMissing ? (
          <div
            role="status"
            data-slot="tech-storage-alert"
            className="flex flex-wrap items-center justify-between gap-space-2 rounded-lg border border-warning-border bg-warning-subtle px-space-3-5 py-space-2-5 text-caption leading-4 text-warning-foreground"
          >
            <span className="flex items-center gap-space-2">
              <Icon name="alert-circle" size={16} className="shrink-0" />
              Storage isn&apos;t configured yet. Configure Cloudflare R2 to upload a logo.
            </span>
            <Link
              href="/admin/settings#storage"
              onClick={(event) => {
                // Navigating away from a dirty sheet asks the leave dialog first (TEC-043). A modified click
                // (Ctrl/Cmd/Shift/Alt) opens a new tab or window and leaves this page as it is. A middle click
                // raises `auxclick`, not `click`, so it never reaches this handler; the button check only guards a
                // synthetic non-primary `click`.
                const newTab =
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey ||
                  event.button !== 0;
                if (newTab || selectDirtyTotal(useUnsavedChanges.getState()) === 0) return;
                event.preventDefault();
                void useUnsavedChanges
                  .getState()
                  .confirmLeave()
                  .then((discard) => {
                    if (discard) router.push("/admin/settings#storage");
                  });
              }}
              className="rounded-xs font-semibold underline underline-offset-4 outline-none focus-visible:ring-focus"
            >
              Configure Storage
            </Link>
          </div>
        ) : null}
      </div>
      <div data-slot="tech-field-initials">
        <Input
          label="Initials"
          name="monogram"
          value={value.monogram}
          placeholder={derived}
          error={errors.monogram}
          helper="Shown on the site when there is no logo. Up to 3 characters."
          autoComplete="off"
          onChange={(e) => onChange({ monogram: e.target.value })}
          onBlur={() => onBlurField("monogram")}
        />
      </div>
      <div data-slot="tech-field-show" className="flex items-center gap-space-3">
        <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
          <span className="text-label-small leading-[18px] text-foreground" aria-hidden="true">
            Show on site
          </span>
          <span id={showHelperId} className="text-caption leading-4 text-muted-foreground">
            Hidden technologies stay here.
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
