// client: Radix Checkbox takes the change handler
"use client";

import { useId } from "react";
import { Checkbox as CheckboxPrimitive } from "radix-ui";
import { Icon } from "@/shared/ui/icon/icon";

type CheckboxProps = {
  checked: boolean | "indeterminate";
  onCheckedChange: (checked: boolean) => void;
  /** Visible label (screen-reader-only when `labelHidden`), wired to the box with htmlFor. */
  label: string;
  /** Hides the label visually (Figma: "hide it only inside table rows where the column explains it"). */
  labelHidden?: boolean;
  disabled?: boolean;
};

/*
 * Figma Checkbox 115:752: 18px box, radius xs (4). Unchecked: `background` fill, 1.5px `input` border, drawn
 * as an inset shadow (Chrome rounds a 1.5px CSS border down to 1px at 1x; the shadow keeps Figma's stroke).
 * Checked: `primary` fill, no border, 14px tick-02 in `primary-foreground`. Indeterminate: `primary` fill,
 * an 8x2 dash (radius 1) in `primary-foreground`. Disabled (node, unchecked): `muted` fill, same border,
 * label muted-foreground, no opacity. A disabled checked or indeterminate box has no node: it keeps its
 * fill at 50% opacity. Label Body/Small 14 / 22, gap 8. Indeterminate reports aria-checked="mixed"
 * (Radix); clicking it reports true. The ring-focus shadow is combined with the stroke for a focused unchecked box
 * (ring-focus alone would be overridden by the stroke shadow). Forced colors (Windows High Contrast): real 1px
 * CanvasText border, Highlight fill when checked or indeterminate, HighlightText tick and dash.
 */
export function Checkbox({
  checked,
  onCheckedChange,
  label,
  labelHidden,
  disabled,
}: CheckboxProps) {
  const id = useId();
  return (
    <div className="inline-flex items-center gap-space-2" data-slot="checkbox-field">
      <CheckboxPrimitive.Root
        id={id}
        data-slot="checkbox"
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
        disabled={disabled}
        className="flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-xs bg-background text-primary-foreground outline-none focus-visible:ring-focus disabled:cursor-not-allowed data-[state=checked]:bg-primary data-[state=checked]:disabled:opacity-50 data-[state=indeterminate]:bg-primary data-[state=indeterminate]:disabled:opacity-50 data-[state=unchecked]:shadow-[inset_0_0_0_1.5px_var(--input)] focus-visible:data-[state=unchecked]:shadow-[inset_0_0_0_1.5px_var(--input),0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] forced-colors:forced-color-adjust-none forced-colors:border forced-colors:border-[CanvasText] forced-colors:bg-[Canvas] forced-colors:text-[HighlightText] forced-colors:data-[state=checked]:bg-[Highlight] forced-colors:data-[state=indeterminate]:bg-[Highlight] forced-colors:disabled:border-[GrayText] data-[state=unchecked]:disabled:bg-muted"
      >
        <CheckboxPrimitive.Indicator data-slot="checkbox-indicator" className="flex">
          {checked === "indeterminate" ? (
            <span
              data-slot="checkbox-dash"
              className="h-0.5 w-2 rounded-[1px] bg-primary-foreground forced-colors:bg-[HighlightText]"
            />
          ) : (
            <Icon name="tick-02" size={14} />
          )}
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <label
        htmlFor={id}
        data-slot="checkbox-label"
        className={
          labelHidden
            ? "sr-only"
            : `text-body-small leading-[22px] whitespace-nowrap ${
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
