// client: roving focus and keyboard selection
"use client";

import { useRef, type KeyboardEvent } from "react";

type SegmentedControlProps = {
  options: { value: string; label: string }[];
  value: string;
  onValueChange: (value: string) => void;
  /** Accessible name of the group. */
  label?: string;
};

/*
 * Figma Segmented Control 115:788: muted track 320x40, radius lg (10), padding 4, gap 2; options share the
 * width, 30 high (hugging a pinned 18px Label/Small line), padding 6 / 12, radius md (8). Active: `background`
 * fill, shadow-xs, foreground text; inactive: muted-foreground. role="radiogroup" of radios: Arrow keys,
 * Home and End move and select (roving tabindex). Focus is the project ring-focus on the option, which
 * replaces the active option's shadow while focused (no Figma node).
 */
export function SegmentedControl({ options, value, onValueChange, label }: SegmentedControlProps) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const selected = options.findIndex((o) => o.value === value);
  const tabbable = selected === -1 ? 0 : selected;

  const move = (to: number) => {
    const next = ((to % options.length) + options.length) % options.length;
    refs.current[next]?.focus();
    onValueChange(options[next]!.value);
  };

  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const keys: Record<string, number> = {
      ArrowRight: index + 1,
      ArrowDown: index + 1,
      ArrowLeft: index - 1,
      ArrowUp: index - 1,
      Home: 0,
      End: options.length - 1,
    };
    if (!(event.key in keys)) return;
    event.preventDefault();
    move(keys[event.key]!);
  };

  return (
    <div
      role="radiogroup"
      aria-label={label}
      data-slot="segmented-control"
      className="flex h-10 w-full items-start gap-space-0-5 rounded-lg bg-muted p-space-1"
    >
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={index === tabbable ? 0 : -1}
            data-slot="segmented-option"
            data-state={active ? "active" : "inactive"}
            onClick={() => onValueChange(option.value)}
            onKeyDown={(e) => onKeyDown(e, index)}
            // The 30px segment keeps its drawn size; an invisible ::after makes the touch target 44px high.
            className={`relative flex h-[30px] min-w-px flex-1 cursor-pointer items-center justify-center rounded-md after:absolute after:inset-x-0 after:-inset-y-[7px] px-space-3 py-space-1-5 text-label-small leading-[18px] whitespace-nowrap outline-none focus-visible:ring-focus ${
              active ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}
