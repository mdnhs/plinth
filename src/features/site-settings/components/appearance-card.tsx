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
import { customAccentPattern } from "@/shared/lib/theme";
import { settingsAccents, settingsModes, type SiteSettings } from "../schemas/settings";
import { SettingsCard } from "./settings-card-shell";

type Mode = (typeof settingsModes)[number];
type Accent = (typeof settingsAccents)[number];
type Choice = Accent | "custom";
const CHOICES: readonly Choice[] = [...settingsAccents, "custom"];
const DEFAULT_CUSTOM = "#6366f1";

const MODE_LABELS: Record<Mode, string> = { light: "Light", dark: "Dark", system: "System" };
const ACCENT_LABELS: Record<Accent, string> = {
  green: "Green",
  blue: "Blue",
  violet: "Violet",
  orange: "Orange",
  rose: "Rose",
};
const HEX_LIKE = /^#?[0-9a-fA-F]{6}$/;
const normalizeHex = (raw: string) => (raw.startsWith("#") ? raw : `#${raw}`).toLowerCase();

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
  customHex,
  onValueChange,
  labelledBy,
  describedBy,
}: {
  value: Choice;
  customHex: string | null;
  onValueChange: (value: Choice) => void;
  labelledBy: string;
  describedBy: string;
}) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = CHOICES.indexOf(value);
  const count = CHOICES.length;

  const move = (to: number) => {
    const next = ((to % count) + count) % count;
    refs.current[next]?.focus();
    onValueChange(CHOICES[next]!);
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
      {CHOICES.map((accent, index) => {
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
            aria-label={accent === "custom" ? "Custom colour" : ACCENT_LABELS[accent]}
            tabIndex={index === (selected === -1 ? 0 : selected) ? 0 : -1}
            data-accent={accent === "custom" ? undefined : accent}
            data-slot="accent-swatch"
            style={
              accent === "custom"
                ? {
                    background:
                      customHex ??
                      "conic-gradient(#ef4444, #eab308, #22c55e, #3b82f6, #a855f7, #ef4444)",
                  }
                : undefined
            }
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
  const [custom, setCustom] = useState<string | null>(settings.accentCustom);
  const [hexDraft, setHexDraft] = useState(settings.accentCustom ?? DEFAULT_CUSTOM);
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
  const dirty =
    mode !== settings.mode || accent !== settings.accent || custom !== settings.accentCustom;
  const choice: Choice = custom ? "custom" : accent;

  const pick = (next: Choice) => {
    if (next === "custom") {
      const hex = custom ?? (customAccentPattern.test(hexDraft) ? hexDraft : DEFAULT_CUSTOM);
      setCustom(hex);
      setHexDraft(hex);
      return;
    }
    setCustom(null);
    setAccent(next);
  };
  const changeHex = (raw: string) => {
    setHexDraft(raw);
    if (HEX_LIKE.test(raw)) setCustom(normalizeHex(raw));
  };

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
      json: { version: settings.version, mode, accent, accentCustom: custom },
    });
    setSaving(false);

    if (res.ok) {
      setMode(res.data.mode);
      setAccent(res.data.accent);
      setCustom(res.data.accentCustom);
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
              value={choice}
              customHex={custom}
              onValueChange={pick}
              labelledBy={ids.accent}
              describedBy={ids.accentMessage}
            />
            <FieldMessage
              id={ids.accentMessage}
              slot="appearance-accent"
              error={errors.accent}
              helper={`${choice === "custom" ? `Custom ${custom}` : ACCENT_LABELS[choice]} · buttons, links and highlights.`}
            />
            {choice === "custom" ? (
              <div data-slot="accent-custom" className="mt-space-2 flex items-center gap-space-2">
                <input
                  type="color"
                  aria-label="Pick a colour"
                  value={custom ?? DEFAULT_CUSTOM}
                  onChange={(e) => changeHex(e.target.value)}
                  className="h-9 w-12 cursor-pointer rounded-md border border-border bg-transparent p-0.5"
                />
                <input
                  type="text"
                  aria-label="Hex colour"
                  value={hexDraft}
                  onChange={(e) => changeHex(e.target.value)}
                  onBlur={() => setHexDraft(custom ?? DEFAULT_CUSTOM)}
                  maxLength={7}
                  spellCheck={false}
                  placeholder="#6366f1"
                  className="h-9 w-28 rounded-md border border-border bg-transparent px-space-2 font-mono text-label-small text-foreground outline-none"
                />
              </div>
            ) : null}
          </div>
        </fieldset>
      </SettingsCard>
    </form>
  );
}
