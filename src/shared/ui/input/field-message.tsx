import { Icon } from "@/shared/ui/icon/icon";

/*
 * Figma Input Helper row (87:672 / 87:698): Caption 12 Medium, 16px line, gap 6. The helper is
 * muted-foreground; the error row adds a 14px alert-circle and uses destructive. Chrome's `normal` line
 * height for Manrope is fractional, Figma's is whole pixels, so the line is pinned (`leading-4`).
 * Shared by Input and Textarea.
 */
export function FieldMessage({
  id,
  slot,
  error,
  helper,
}: {
  id: string;
  slot: string;
  error?: string;
  helper?: string;
}) {
  if (error) {
    return (
      <div
        className="flex items-center gap-space-1-5 text-destructive"
        data-slot={`${slot}-error-row`}
      >
        <Icon name="alert-circle" size={14} />
        <p id={id} data-slot={`${slot}-error`} className="min-w-px flex-1 text-caption leading-4">
          {error}
        </p>
      </div>
    );
  }
  if (helper) {
    return (
      <p
        id={id}
        data-slot={`${slot}-helper`}
        className="text-caption leading-4 text-muted-foreground"
      >
        {helper}
      </p>
    );
  }
  return null;
}

/** The classes of the bordered field box shared by Input and Textarea (Figma Box 87:665). */
export const FIELD_BOX =
  "w-full rounded-md border border-input bg-background px-space-3 py-space-2-5 text-body-small text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-focus aria-invalid:border-destructive aria-invalid:focus-visible:ring-focus-error disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";
