// client: the Display card's switches and select call the page's save-at-once handler (TEC-033)
"use client";

import { useId } from "react";
import { SelectField } from "@/features/content-editor/client";
import { Switch } from "@/shared/ui/switch";
import { SCROLL_SPEED_OPTIONS } from "../../lib/admin";
import type { DisplaySettings, TechStackScrollSpeed } from "../../schemas/tech-stack";

export type DisplayCardProps = {
  settings: DisplaySettings;
  /** Offline: every control is disabled (TEC-033). */
  disabled: boolean;
  /** One control changed: the page saves it at once (the Switch rule) and reverts it on failure. */
  onChange: (patch: Partial<DisplaySettings>) => void;
};

const TOGGLES = [
  {
    key: "autoScroll",
    title: "Auto-scroll",
    description: "Logos slide slowly; pauses on hover and for reduced motion.",
  },
  { key: "showNames", title: "Show names", description: "Small label under each logo." },
  {
    key: "grayscaleUntilHover",
    title: "Grayscale until hover",
    description: "Keeps the strip calm next to colorful projects.",
  },
] as const;

function ToggleRow({
  title,
  description,
  checked,
  disabled,
  onCheckedChange,
}: {
  title: string;
  description: string;
  checked: boolean;
  disabled: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const descriptionId = useId();
  return (
    <div data-slot="tech-display-toggle" className="flex items-start gap-space-3">
      <div className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <span className="text-label-small leading-[18px] text-foreground" aria-hidden="true">
          {title}
        </span>
        <span id={descriptionId} className="text-caption leading-4 text-muted-foreground">
          {description}
        </span>
      </div>
      <Switch
        label={title}
        labelHidden
        checked={checked}
        disabled={disabled}
        describedBy={descriptionId}
        // A 44px hit area around the 36x20 switch (TEC-053: the controls keep 44px rows on mobile).
        expandedTouchTarget
        onCheckedChange={onCheckedChange}
      />
    </div>
  );
}

/**
 * `Card / Display` (`97:2961`): 360 wide, padding 20, gap 16, radius xl, 1px `border`, `card`, Shadow/sm. Title
 * "Display on the site" (Heading/H4); three toggle rows (`97:2963`: the label and caption stack, gap 2, then the
 * 36x20 switch, gap 12, items at the top); the Scroll speed select (`97:2981`), disabled while Auto-scroll is off
 * (OD-175).
 */
export function DisplayCard({ settings, disabled, onChange }: DisplayCardProps) {
  const titleId = useId();
  return (
    <section
      aria-labelledby={titleId}
      data-slot="tech-display-card"
      className="flex flex-col gap-space-4 rounded-xl border border-border bg-card p-space-5 shadow-sm"
    >
      <h2 id={titleId} className="text-heading-h4 leading-[19px] text-foreground">
        Display on the site
      </h2>
      {TOGGLES.map((toggle) => (
        <ToggleRow
          key={toggle.key}
          title={toggle.title}
          description={toggle.description}
          checked={settings[toggle.key]}
          disabled={disabled}
          onCheckedChange={(checked) => onChange({ [toggle.key]: checked })}
        />
      ))}
      <div data-slot="tech-display-speed">
        <SelectField
          label="Scroll speed"
          value={settings.scrollSpeed}
          options={SCROLL_SPEED_OPTIONS}
          disabled={disabled || !settings.autoScroll}
          onChange={(value) => onChange({ scrollSpeed: value as TechStackScrollSpeed })}
        />
      </div>
    </section>
  );
}
