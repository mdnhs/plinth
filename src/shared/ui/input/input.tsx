import type { ComponentProps, ReactNode } from "react";
import { useId } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";
import { FIELD_BOX, FieldMessage } from "./field-message";

type InputProps = Omit<ComponentProps<"input">, "aria-invalid"> & {
  label: string;
  /** Error message: marks the field invalid and replaces the helper. */
  error?: string;
  /** Helper line under the field (Figma shows one by default). */
  helper?: string;
  /** Right-aligned counter in the label row, for example "0 / 160". */
  counter?: string;
  /** Optional 16px leading icon inside the input box (e.g. auth email/password fields). */
  leadingIcon?: IconName;
  /** Optional leading text adornment in the icon's slot (e.g. "@" before a handle); decorative, aria-hidden. */
  leadingText?: string;
  /** Optional right-aligned action link/button in the label row (e.g. Forgot password?). */
  labelAction?: ReactNode;
};

/*
 * Figma Input 87:717 (320 wide): Label/Small 13 Medium (18px line), Box 44 = 1px border + 10px padding +
 * Body/Small 14 / 22 (the node uses Body/Small, not Mono/Input), radius md, gap 6 between rows.
 * States: Focus = ring-focus, Error = destructive border, Error focus = ring-focus-error,
 * Disabled = muted fill and muted text. Server component: useId only.
 */
export function Input({
  label,
  error,
  helper,
  counter,
  leadingIcon,
  leadingText,
  labelAction,
  id,
  className,
  ...props
}: InputProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  const messageId = `${fieldId}-message`;
  const hasMessage = Boolean(error || helper);
  // The caller's aria-describedby is kept and the message id added. The counter is left out: it changes
  // with every keystroke and would only add noise when the field is read.
  const describedBy =
    [props["aria-describedby"], hasMessage ? messageId : undefined].filter(Boolean).join(" ") ||
    undefined;

  const box = (
    <input
      data-slot="input"
      {...props}
      id={fieldId}
      aria-invalid={error ? true : undefined}
      aria-describedby={describedBy}
      className={[FIELD_BOX, leadingIcon || leadingText ? "pl-9" : "", className]
        .filter(Boolean)
        .join(" ")}
    />
  );

  return (
    <div className="flex w-full flex-col gap-space-1-5" data-slot="input-field">
      <div className="flex items-start gap-space-2">
        <label
          htmlFor={fieldId}
          data-slot="input-label"
          className="min-w-px flex-1 text-label-small leading-[18px] text-foreground"
        >
          {label}
        </label>
        {labelAction}
        {counter ? (
          <span
            data-slot="input-counter"
            className="text-caption leading-4 whitespace-nowrap text-muted-foreground"
          >
            {counter}
          </span>
        ) : null}
      </div>
      {leadingIcon || leadingText ? (
        <div className="relative">
          {/* x 13 = the 1px stroke + the Box's 12px padding (Figma 87:717 Leading icon); was 1px left of it. */}
          <span
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-[13px] flex -translate-y-1/2 text-muted-foreground"
          >
            {leadingIcon ? (
              <Icon name={leadingIcon} size={16} />
            ) : (
              <span data-slot="input-leading-text" className="text-body-small">
                {leadingText}
              </span>
            )}
          </span>
          {box}
        </div>
      ) : (
        box
      )}
      <FieldMessage id={messageId} slot="input" error={error} helper={helper} />
    </div>
  );
}
