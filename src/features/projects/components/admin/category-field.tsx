// client: the Type select switches to a text input for "New category…" (PRJ-038, OD-139)
"use client";

import { useId, useState } from "react";
import { SelectField } from "@/features/content-editor/client";
import { Input } from "@/shared/ui/input";
import { FieldMessage } from "@/shared/ui/input/field-message";
import { PROJECT_LIMITS } from "../../schemas/project";

const NEW = "\u0000new";

/**
 * The project category (PRJ-038, OD-139): the shared `SelectField` (`163:6749`), listing the categories already used
 * plus "New category…", which turns the field into a text input.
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
    <SelectField
      id={id}
      label="Type"
      value={value}
      options={[
        { value: "", label: "No type" },
        ...all.map((category) => ({ value: category, label: category })),
        { value: NEW, label: "New category…" },
      ]}
      invalid={Boolean(error)}
      describedBy={error ? `${id}-message` : undefined}
      onChange={(next) => {
        if (next === NEW) {
          onChange("");
          setTyping(true);
          return;
        }
        onChange(next);
      }}
      onBlur={onBlur}
    >
      {/* The Input's message row: the error under the select, read with it (Task 4 review M5). */}
      <FieldMessage id={`${id}-message`} slot="select" error={error} />
    </SelectField>
  );
}
