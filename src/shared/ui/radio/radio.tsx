// client: Radix RadioGroup takes the change handler
"use client";

import { useId, type ReactNode } from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";

type RadioGroupProps = {
  value: string;
  onValueChange: (value: string) => void;
  children: ReactNode;
  /** Accessible name of the group. */
  label?: string;
};

export function RadioGroup({ value, onValueChange, children, label }: RadioGroupProps) {
  return (
    <RadioGroupPrimitive.Root
      data-slot="radio-group"
      value={value}
      onValueChange={onValueChange}
      aria-label={label}
      className="flex flex-col items-start gap-space-2"
    >
      {children}
    </RadioGroupPrimitive.Root>
  );
}

type RadioProps = {
  value: string;
  /** Visible label, wired to the radio with htmlFor. */
  label: string;
  disabled?: boolean;
};

/*
 * Figma Radio 115:759: an 18px circle. Unchecked: `background` fill, 1.5px `input` border (an inset shadow:
 * Chrome rounds a 1.5px CSS border down to 1px at 1x). Checked: a 5px `primary` ring around a `background`
 * centre (forced colors: CanvasText border, Highlight disc, Canvas dot; the focused unchecked circle combines
 * the stroke and the ring shadows), drawn as a `primary` disc with an 8px `background` dot (the ring-focus border would replace a
 * real 5px border on focus). Label Body/Small 14 / 22, gap 8. No Disabled node:
 * disabled follows the Checkbox node (`muted` fill, label muted-foreground; a checked one keeps its ring
 * at 50% opacity).
 */
export function Radio({ value, label, disabled }: RadioProps) {
  const id = useId();
  return (
    <div className="inline-flex items-center gap-space-2" data-slot="radio-field">
      <RadioGroupPrimitive.Item
        id={id}
        value={value}
        disabled={disabled}
        data-slot="radio"
        className="flex size-[18px] shrink-0 cursor-pointer items-center justify-center rounded-full bg-background outline-none focus-visible:ring-focus disabled:cursor-not-allowed data-[state=checked]:bg-primary data-[state=checked]:disabled:opacity-50 data-[state=unchecked]:shadow-[inset_0_0_0_1.5px_var(--input)] focus-visible:data-[state=unchecked]:shadow-[inset_0_0_0_1.5px_var(--input),0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced forced-colors:forced-color-adjust-none forced-colors:border forced-colors:border-[CanvasText] forced-colors:bg-[Canvas] forced-colors:data-[state=checked]:bg-[Highlight] forced-colors:disabled:border-[GrayText] data-[state=unchecked]:disabled:bg-muted"
      >
        <RadioGroupPrimitive.Indicator
          data-slot="radio-dot"
          className="block size-2 rounded-full bg-background forced-colors:bg-[Canvas]"
        />
      </RadioGroupPrimitive.Item>
      <label
        htmlFor={id}
        data-slot="radio-label"
        className={`text-body-small leading-[22px] whitespace-nowrap ${
          disabled ? "cursor-not-allowed text-muted-foreground" : "cursor-pointer text-foreground"
        }`}
      >
        {label}
      </label>
    </div>
  );
}
