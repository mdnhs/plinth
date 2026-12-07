// client: chip input with keyboard add/remove and suggestions (EXP-036, OD-97)
"use client";

import { useId, useState } from "react";
import { Chip } from "@/shared/ui/chip";
import { Icon } from "@/shared/ui/icon/icon";

export type ChipInputProps = {
  /** Base of the `data-slot` values (`<slot>`, `<slot>-box`), e.g. "experience-skills". */
  slot: string;
  /** Default `<slot>-suggestions`. */
  suggestionsTestId?: string;
  label: string;
  value: string[];
  onChange: (value: string[]) => void;
  /** Most chips; the input is disabled when full. */
  max: number;
  /** Longest chip; longer text is cut. */
  maxLength: number;
  /** Up to 3 suggestions for what is typed (already without the chips present). */
  suggestions: (typed: string) => readonly string[];
  /** The keyboard hint after the suggestions, e.g. "Press Enter to add, Backspace to remove". */
  hint: string;
  placeholder?: string;
  error?: string;
  /** A narrower text input (40 instead of 80 px), so the chips of a 291-wide column stay on one line (BLG-039). */
  compact?: boolean;
};

/**
 * The chip input of Skills & tools `100:5268`: label row with `N / max`, the chip box (1px `input`, radius md,
 * padding 8, gap 6; focus ring on the box), up to 3 suggestions (pills: 1px `border`, radius full, padding 4/8, 12px
 * plus-sign) and the keyboard hint. Enter adds, Backspace on an empty input removes the last chip, × removes one; a
 * chip already present (any case) is not added twice.
 */
export function ChipInput({
  slot,
  suggestionsTestId = `${slot}-suggestions`,
  label,
  value,
  onChange,
  max,
  maxLength,
  suggestions: suggest,
  hint,
  placeholder,
  error,
  compact = false,
}: ChipInputProps) {
  const id = useId();
  const hintId = `${id}-hint`;
  const [text, setText] = useState("");
  const full = value.length >= max;

  const add = (raw: string) => {
    const chip = raw.trim().slice(0, maxLength);
    if (!chip || full) return;
    if (value.some((s) => s.toLowerCase() === chip.toLowerCase())) return;
    onChange([...value, chip]);
    setText("");
  };
  const suggestions = suggest(text);

  return (
    <div data-slot={slot} className="flex flex-col gap-space-1-5">
      <div className="flex items-start">
        <label
          htmlFor={id}
          className="min-w-px flex-1 text-label-small leading-[18px] text-foreground"
        >
          {label}
        </label>
        <span className="text-caption leading-4 whitespace-nowrap text-muted-foreground">
          {value.length} / {max}
        </span>
      </div>
      <div
        data-slot={`${slot}-box`}
        data-invalid={error ? true : undefined}
        className="flex flex-wrap content-center items-center gap-space-1-5 rounded-md border border-input bg-background p-space-2 has-[input:focus-visible]:ring-focus data-[invalid]:border-destructive"
      >
        {value.map((chip) => (
          <Chip key={chip} onRemove={() => onChange(value.filter((s) => s !== chip))}>
            {chip}
          </Chip>
        ))}
        <input
          id={id}
          value={text}
          disabled={full}
          aria-describedby={hintId}
          aria-invalid={error ? true : undefined}
          placeholder={value.length === 0 ? placeholder : undefined}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add(text);
            } else if (e.key === "Backspace" && text === "" && value.length > 0) {
              e.preventDefault();
              onChange(value.slice(0, -1));
            }
          }}
          className={`h-[22px] ${compact ? "min-w-[40px]" : "min-w-[80px]"} flex-1 bg-transparent text-body-small text-foreground outline-none placeholder:text-muted-foreground`}
        />
      </div>
      <div
        id={hintId}
        data-testid={suggestionsTestId}
        className="flex flex-wrap items-center gap-space-1-5 text-caption leading-4 text-muted-foreground"
      >
        {suggestions.length > 0 && !full ? (
          <>
            <span>Suggestions:</span>
            {suggestions.map((chip) => (
              <button
                key={chip}
                type="button"
                aria-label={`Add ${chip}`}
                onClick={() => add(chip)}
                className="inline-flex cursor-pointer items-center gap-space-1 rounded-full border border-border px-space-2 py-space-1 text-label-xsmall leading-4 text-foreground outline-none hover:bg-accent focus-visible:ring-focus"
              >
                <Icon name="plus-sign" size={12} />
                {chip}
              </button>
            ))}
          </>
        ) : null}
        <span>{`· ${hint}`}</span>
      </div>
      {error ? <p className="text-caption text-destructive">{error}</p> : null}
    </div>
  );
}
