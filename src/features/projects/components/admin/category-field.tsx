// client: the Type select switches to a text input for "New category…" (PRJ-038, OD-139)
"use client";

import { useId, useState } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import { Input } from "@/shared/ui/input";
import { FieldMessage } from "@/shared/ui/input/field-message";
import { PROJECT_LIMITS } from "../../schemas/project";

const NEW = "\u0000new";

/**
 * The project category (PRJ-038, OD-139): a select drawn as the Input box with the 16px arrow-down-01 chevron
 * (`163:6749`), listing the categories already used plus "New category…", which turns the field into a text input.
 */
export function CategoryField({
  value,
  options,
  error,
  onChange,
  onBlur,
}: {
  value: string;
  /** The categories of the other projects (OD-139). */
  options: readonly string[];
  error?: string;
  onChange: (value: string) => void;
  onBlur: () => void;
}) {
  const id = useId();
  const [typing, setTyping] = useState(false);
  const known = options.some((o) => o === value);
  const all = value && !known ? [value, ...options] : [...options];
  if (typing) {
    return (
      <Input
        label="Type"
        autoFocus
        value={value}
        maxLength={PROJECT_LIMITS.category}
        placeholder="New category"
        helper="A new category, e.g. Web apps. It becomes a filter on the projects page."
        error={error}
        onChange={(e) => onChange(e.target.value)}
        onBlur={() => {
          onBlur();
          setTyping(false);
        }}
      />
    );
  }
  return (
    <div className="flex w-full flex-col gap-space-1-5" data-slot="input-field">
      <label htmlFor={id} className="text-label-small leading-[18px] text-foreground">
        Type
      </label>
      <div className="relative">
        <select
          id={id}
          value={value}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-message` : undefined}
          onChange={(e) => {
            if (e.target.value === NEW) {
              onChange("");
              setTyping(true);
              return;
            }
            onChange(e.target.value);
          }}
          onBlur={onBlur}
          data-slot="select"
          className="h-11 w-full cursor-pointer appearance-none rounded-md border border-input bg-background py-space-2-5 pr-9 pl-space-3 text-body-small text-foreground outline-none focus-visible:ring-focus aria-invalid:border-destructive aria-invalid:focus-visible:ring-focus-error"
        >
          <option value="">No type</option>
          {all.map((category) => (
            <option key={category} value={category}>
              {category}
            </option>
          ))}
          <option value={NEW}>New category…</option>
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-[13px] flex -translate-y-1/2 text-muted-foreground"
        >
          <Icon name="arrow-down-01" size={16} />
        </span>
      </div>
      {/* The Input's message row: the error under the select, read with it (Task 4 review M5). */}
      <FieldMessage id={`${id}-message`} slot="select" error={error} />
    </div>
  );
}
