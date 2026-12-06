import { useId, type ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";

export type SelectOption = { value: string; label: string };

export type SelectFieldProps = {
  /** The select's id; generated when omitted. */
  id?: string;
  label: string;
  value: string;
  options: readonly SelectOption[];
  onChange: (value: string) => void;
  onBlur?: () => void;
  /** The id of the message that describes the select (an error row passed as `children`). */
  describedBy?: string;
  invalid?: boolean;
  disabled?: boolean;
  /** Rendered under the select, e.g. a `FieldMessage`. */
  children?: ReactNode;
};

/**
 * A native select drawn as the Input box with the 16px arrow-down-01 chevron (Experience Employment type `100:5213`,
 * OD-97; Projects Type `163:6749`): label Label Small 18px, box h 44, radius md, `input` border, padding 10/36/10/12.
 */
export function SelectField({
  id,
  label,
  value,
  options,
  onChange,
  onBlur,
  describedBy,
  invalid,
  disabled,
  children,
}: SelectFieldProps) {
  const generated = useId();
  const selectId = id ?? generated;
  return (
    <div className="flex w-full flex-col gap-space-1-5" data-slot="input-field">
      <label htmlFor={selectId} className="text-label-small leading-[18px] text-foreground">
        {label}
      </label>
      <div className="relative">
        <select
          id={selectId}
          value={value}
          disabled={disabled}
          aria-invalid={invalid ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          data-slot="select"
          className="h-11 w-full cursor-pointer appearance-none rounded-md border border-input bg-background py-space-2-5 pr-9 pl-space-3 text-body-small text-foreground outline-none focus-visible:ring-focus aria-invalid:border-destructive aria-invalid:focus-visible:ring-focus-error disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-[13px] flex -translate-y-1/2 text-muted-foreground"
        >
          <Icon name="arrow-down-01" size={16} />
        </span>
      </div>
      {children}
    </div>
  );
}
