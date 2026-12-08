// client: Radix Switch takes the change handler
"use client";

import { useId } from "react";
import { Switch as SwitchPrimitive } from "radix-ui";

type SwitchProps = {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Visible (or screen-reader-only when `labelHidden`) label, wired to the switch with htmlFor. */
  label: string;
  labelHidden?: boolean;
  /** Expands hit area to 44px without changing visual track dimensions (`SEC-032`). */
  expandedTouchTarget?: boolean;
  disabled?: boolean;
  /**
   * Label before the switch, Label/Small, gap 10 (the option rows of the editor's Status badge box, Figma
   * `96:2755` / `96:2759`); default: after it in Body/Small, gap 8.
   */
  labelStart?: boolean;
  /** The id of a helper line that describes the switch (e.g. a row's caption). */
  describedBy?: string;
  /** The switch's value is not allowed (an inline error describes it): `aria-invalid`, focusable as the first error. */
  invalid?: boolean;
};

/*
 * Figma Switch 74:653: a 36x20 track with a 16px thumb (shadow-xs). On: `brand` fill, white (`background`)
 * thumb at x = 18, no border. Off: `muted` fill, 1px `input` border, `input` thumb at x = 3, y = 2.
 * The node has no label and no Disabled or Focus variant: the label (Body/Small, gap 8, as in Checkbox),
 * the 50% disabled opacity and the project ring-focus are additions (docs/figma-issues.md).
 * The thumb is positioned from the padding box, so the 1px border the ring adds on focus is compensated
 * for the On state (it has no border at rest), and in forced colors (CanvasText border, Highlight On track,
 * HighlightText / CanvasText thumb).
 */
export function Switch({
  checked,
  onCheckedChange,
  label,
  labelHidden,
  expandedTouchTarget,
  disabled,
  labelStart,
  describedBy,
  invalid,
}: SwitchProps) {
  const id = useId();
  return (
    <div
      className={`inline-flex items-center ${labelStart ? "flex-row-reverse gap-space-2-5" : "gap-space-2"}`}
      data-slot="switch-field"
    >
      <SwitchPrimitive.Root
        id={id}
        data-slot="switch"
        checked={checked}
        onCheckedChange={onCheckedChange}
        disabled={disabled}
        aria-describedby={describedBy}
        aria-invalid={invalid || undefined}
        className={[
          "relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full bg-muted outline-none focus-visible:ring-focus disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-brand data-[state=checked]:focus-visible:[&>span]:top-px data-[state=checked]:focus-visible:[&>span]:left-[17px] data-[state=unchecked]:border data-[state=unchecked]:border-input forced-colors:forced-color-adjust-none forced-colors:border forced-colors:border-[CanvasText] forced-colors:bg-[Canvas] forced-colors:data-[state=checked]:bg-[Highlight] forced-colors:data-[state=checked]:[&>span]:top-px forced-colors:data-[state=checked]:[&>span]:left-[17px]",
          // A 44x44 box centred on the 36x20 track (TEC-053): its size does not depend on the border the track
          // has (unchecked, focus ring, forced colors), unlike insets taken from the padding box.
          expandedTouchTarget
            ? "after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2"
            : "",
        ]
          .filter(Boolean)
          .join(" ")}
      >
        <SwitchPrimitive.Thumb
          data-slot="switch-thumb"
          className="pointer-events-none absolute block size-4 rounded-full shadow-xs data-[state=checked]:top-0.5 data-[state=checked]:left-[18px] data-[state=checked]:bg-background forced-colors:data-[state=checked]:bg-[HighlightText] forced-colors:data-[state=unchecked]:bg-[CanvasText] data-[state=unchecked]:top-px data-[state=unchecked]:left-0.5 data-[state=unchecked]:bg-input"
        />
      </SwitchPrimitive.Root>
      <label
        htmlFor={id}
        data-slot="switch-label"
        className={
          labelHidden
            ? "sr-only"
            : `${labelStart ? "text-label-small leading-[18px]" : "text-body-small leading-[22px]"} whitespace-nowrap ${
                disabled
                  ? "cursor-not-allowed text-muted-foreground"
                  : "cursor-pointer text-foreground"
              }`
        }
      >
        {label}
      </label>
    </div>
  );
}
