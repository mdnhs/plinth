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
  let content = null;
  if (error) {
    content = (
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
  } else if (helper) {
    content = (
      <p
        id={id}
        data-slot={`${slot}-helper`}
        className="text-caption leading-4 text-muted-foreground"
      >
        {helper}
      </p>
    );
  }
  /*
   * The live region is always in the DOM, so an error that appears after a submit is announced politely
   * (a region mounted together with its text is not). Empty, it is a flex child of the field column, so
   * its 6px gap is cancelled with a negative margin: the layout equals Figma's (no message row).
   */
  return (
    <div aria-live="polite" data-slot={`${slot}-message`} className="empty:-mt-space-1-5">
      {content}
    </div>
  );
}

/** The classes of the bordered field box shared by Input and Textarea (Figma Box 87:665). */
export const FIELD_BOX =
  "w-full rounded-md border border-input bg-background px-space-3 py-space-2-5 text-body-small text-foreground outline-none placeholder:text-muted-foreground focus-visible:ring-focus aria-invalid:border-destructive aria-invalid:focus-visible:ring-focus-error disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground";
