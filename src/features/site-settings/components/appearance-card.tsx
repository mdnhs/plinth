// client: Appearance card with mode/accent pickers, roving keyboard focus, dirty guard and versioned PATCH
"use client";

import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  adminFetch,
  showApiErrorToast,
  useOnline,
  useUnsavedChanges,
} from "@/features/admin-shell/client";
import { Button } from "@/shared/ui/button";
import { FieldMessage } from "@/shared/ui/input/field-message";
import { SegmentedControl } from "@/shared/ui/segmented-control";
import { toast } from "@/shared/ui/toast";
import { settingsAccents, settingsModes, type SiteSettings } from "../schemas/settings";
import { SettingsCard } from "./settings-card-shell";

type Mode = (typeof settingsModes)[number];
type Accent = (typeof settingsAccents)[number];

const MODE_LABELS: Record<Mode, string> = { light: "Light", dark: "Dark", system: "System" };
const ACCENT_LABELS: Record<Accent, string> = {
  green: "Green",
  blue: "Blue",
  violet: "Violet",
  orange: "Orange",
  rose: "Rose",
};

export type AppearanceCardProps = {
  settings: SiteSettings;
  onSaved: (next: SiteSettings) => void;
};

/**
 * Accent swatches: a radiogroup of round chips. Each chip sets `data-accent` on itself, so `bg-accent-500`
 * (an `@theme inline` token) resolves to that accent's brand colour from tokens.css; no hex here.
 * Arrow keys, Home and End move and select (roving tabindex), as in SegmentedControl.
 */
function AccentSwatches({
  value,
  onValueChange,
  labelledBy,
  describedBy,
}: {
  value: Accent;
  onValueChange: (value: Accent) => void;
  labelledBy: string;
  describedBy: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = settingsAccents.indexOf(value);
  const count = settingsAccents.length;

  const move = (to: number) => {
    const next = ((to % count) + count) % count;
    refs.current[next]?.focus();
    onValueChange(settingsAccents[next]!);
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const keys: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: count - 1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    move(keys[event.key]!);
  };

  return (
    <div
      role="radiogroup"
      aria-labelledby={labelledBy}
      aria-describedby={describedBy}
      data-slot="accent-swatches"
      className="flex h-10 items-center gap-space-3 px-space-1"
    >
      {settingsAccents.map((accent, index) => {
        const active = accent === value;
        return (
          <button
            key={accent}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            aria-label={ACCENT_LABELS[accent]}
            tabIndex={index === (selected === -1 ? 0 : selected) ? 0 : -1}
            data-accent={accent}
            data-slot="accent-swatch"
            data-state={active ? "active" : "inactive"}
            onClick={() => onValueChange(accent)}
            onKeyDown={(e) => onKeyDown(e, index)}
            // 28px chip; an invisible ::after keeps a 44px touch target. Selected: a `foreground` ring 2px
            // outside a `card` gap; focus adds the project ring-focus glow (30% brand) outside it.
            className={[
              "relative size-7 shrink-0 cursor-pointer rounded-full bg-accent-500 outline-none after:absolute after:-inset-2 focus-forced disabled:cursor-not-allowed disabled:opacity-50",
              active
                ? "shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--foreground)] focus-visible:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--foreground),0_0_0_7px_color-mix(in_srgb,var(--brand)_30%,transparent)]"
                : "focus-visible:shadow-[0_0_0_2px_var(--card),0_0_0_4px_var(--ring),0_0_0_7px_color-mix(in_srgb,var(--brand)_30%,transparent)]",
            ].join(" ")}
          />
        );
      })}
    </div>
  );
}

/**
 * Appearance card (`SET-050..054`, OD-71 owner decision (b)): the site theme's Mode (Light / Dark / System)
 * and Accent. No Figma node: built from the Settings card parts (`99:3570`), SegmentedControl (`115:788`) and
 * the accent tokens. Saves `{ mode, accent, version }` through `PATCH /api/admin/settings`; the public site
 * shows it after the `site-settings` revalidation (SET-004, SET-012).
 */
export function AppearanceCard({ settings, onSaved }: AppearanceCardProps) {
  const [mode, setMode] = useState<Mode>(settings.mode);
  const [accent, setAccent] = useState<Accent>(settings.accent);
  const [errors, setErrors] = useState<{ mode?: string; accent?: string }>({});
  const [saving, setSaving] = useState(false);
  const uid = useId();
  const ids = {
    mode: `${uid}-mode`,
    modeMessage: `${uid}-mode-message`,
    accent: `${uid}-accent`,
    accentMessage: `${uid}-accent-message`,
  };

  const online = useOnline();
  const dirty = mode !== settings.mode || accent !== settings.accent;

  useEffect(() => {
    useUnsavedChanges.getState().register("settings:appearance", { dirtyCount: dirty ? 1 : 0 });
  }, [dirty]);

  useEffect(() => {
    return () => {
      useUnsavedChanges.getState().unregister("settings:appearance");
    };
  }, []);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (!dirty) return;
    setSaving(true);
    setErrors({});
    const res = await adminFetch<SiteSettings>("/api/admin/settings", {
      method: "PATCH",
      json: { version: settings.version, mode, accent },
    });
    setSaving(false);

    if (res.ok) {
      setMode(res.data.mode);
      setAccent(res.data.accent);
      onSaved(res.data);
      toast({ type: "success", title: "Appearance saved" });
      return;
    }

    if (res.kind === "validation") {
      setErrors({ mode: res.fieldErrors.mode, accent: res.fieldErrors.accent });
      return;
    }

    showApiErrorToast(res);
  };

  return (
    <form onSubmit={handleSubmit} noValidate>
      <SettingsCard
        id="appearance"
        title="Appearance"
        description="Theme of the public site."
        footer={
          <Button
            type="submit"
            variant="primary"
            disabled={!online || !dirty || saving}
            className="min-w-[111px]"
          >
            {saving ? "Saving…" : "Save appearance"}
          </Button>
        }
      >
        <fieldset
          disabled={saving}
          className="m-0 grid min-w-0 items-start gap-space-4 border-0 p-0 sm:grid-cols-2"
        >
          <div className="flex w-full flex-col gap-space-1-5" data-slot="appearance-mode">
            <span id={ids.mode} className="text-label-small leading-[18px] text-foreground">
              Mode
            </span>
            <div className="sm:max-w-[320px]">
              <SegmentedControl
                label="Mode"
                options={settingsModes.map((m) => ({ value: m, label: MODE_LABELS[m] }))}
                value={mode}
                onValueChange={(v) => setMode(v as Mode)}
              />
            </div>
            <FieldMessage
              id={ids.modeMessage}
              slot="appearance-mode"
              error={errors.mode}
              helper="System follows each visitor’s device setting."
            />
          </div>

          <div className="flex w-full flex-col gap-space-1-5" data-slot="appearance-accent">
            <span id={ids.accent} className="text-label-small leading-[18px] text-foreground">
              Accent
            </span>
            <AccentSwatches
              value={accent}
              onValueChange={setAccent}
              labelledBy={ids.accent}
              describedBy={ids.accentMessage}
            />
            <FieldMessage
              id={ids.accentMessage}
              slot="appearance-accent"
              error={errors.accent}
              helper={`${ACCENT_LABELS[accent]} · buttons, links and highlights.`}
            />
          </div>
        </fieldset>
      </SettingsCard>
    </form>
  );
}
