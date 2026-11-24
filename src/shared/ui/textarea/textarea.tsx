import type { ComponentProps } from "react";
import { useId } from "react";
import { FIELD_BOX, FieldMessage } from "@/shared/ui/input/field-message";

type TextareaProps = Omit<ComponentProps<"textarea">, "aria-invalid"> & {
  label: string;
  /** Error message: marks the field invalid and replaces the helper. */
  error?: string;
  /** Helper line under the field. */
  helper?: string;
  /** Right-aligned counter in the label row, for example "118 / 180" (always shown in Figma). */
  counter?: string;
};

/*
 * Figma Textarea 87:718 (480 wide): same label row, box and rows as Input, but the box is at least 88
 * high and grows with its text (two Body/Small lines of 22 = 44 + 20 + 2 = 66 fit in the minimum).
 */
export function Textarea({
  label,
  error,
  helper,
  counter,
  id,
  className,
  ...props
}: TextareaProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  const messageId = `${fieldId}-message`;
  const hasMessage = Boolean(error || helper);
  // The caller's aria-describedby is kept and the message id added. The counter is left out: it changes
  // with every keystroke and would only add noise when the field is read.
  const describedBy =
    [props["aria-describedby"], hasMessage ? messageId : undefined].filter(Boolean).join(" ") ||
    undefined;
  return (
    <div className="flex w-full flex-col gap-space-1-5" data-slot="textarea-field">
      <div className="flex items-start gap-space-2">
        <label
          htmlFor={fieldId}
          data-slot="textarea-label"
          className="min-w-px flex-1 text-label-small leading-[18px] text-foreground"
        >
          {label}
        </label>
        {counter ? (
          <span
            data-slot="textarea-counter"
            className="text-caption leading-4 whitespace-nowrap text-muted-foreground"
          >
            {counter}
          </span>
        ) : null}
      </div>
      <textarea
        data-slot="textarea"
        {...props}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={[FIELD_BOX, "field-sizing-content min-h-[88px] resize-none", className]
          .filter(Boolean)
          .join(" ")}
      />
      <FieldMessage id={messageId} slot="textarea" error={error} helper={helper} />
    </div>
  );
}
