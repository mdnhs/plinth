import type { ReactNode } from "react";
import { Icon } from "@/shared/ui/icon/icon";
import type { IconName } from "@/shared/ui/icon/icons";

export type ToastType = "success" | "error" | "info";
export type ToastAction = {
  label: string;
  onClick: () => void;
  /** Disabled while the browser is offline (an action that needs the server, such as Undo, MSG-056). */
  offlineDisabled?: boolean;
};

export type ToastProps = {
  type: ToastType;
  title: string;
  description?: ReactNode;
  /** Figma "Action" (shown in every Type, "include Undo for destructive actions"). */
  action?: ToastAction;
  /** Shows the Figma Close (16px cancel-01) as a "Dismiss notification" button. */
  onDismiss?: () => void;
  /** Renders the action disabled (the Toaster sets it from `offlineDisabled` and the connection). */
  actionDisabled?: boolean;
};

// Figma icons and colours per Type (get_variable_defs on 87:839, 87:850, 87:862).
const types: Record<ToastType, { icon: IconName; className: string }> = {
  success: { icon: "checkmark-circle-02", className: "text-brand" },
  error: { icon: "alert-circle", className: "text-destructive" },
  info: { icon: "inbox", className: "text-foreground" },
};

// The 3px accent shadow of ring-focus without its 1px border (it would move the text); in forced colors
// the shadow is dropped, so a transparent outline (shown as a system colour there) carries the focus.
const focus =
  "rounded-none outline-none focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--brand)_30%,transparent)] focus-visible:focus-forced focus-visible:outline-hidden";

/*
 * Figma Toast 87:872 (Type=Success 87:838, Error 87:849, Info 87:861), 360x65: `background`, 1px `border`,
 * radius xl, Shadow/md, padding 14/16, gap 12, items at the top. 20px type icon; text stack (gap 2) with the
 * title in Heading/H5 (Bricolage 14 SemiBold, -1%: not a project text style, as in the Project Card) on a
 * 17px line and the description in Caption `muted-foreground` on a 16px line (Figma whole-pixel auto line
 * heights; Chrome's `normal` is fractional, so both are pinned); "Undo" in Label/Strong (19px line);
 * a 16px `muted-foreground` Close. Errors are alerts, the other types status messages.
 */
export function Toast({ type, title, description, action, onDismiss, actionDisabled }: ToastProps) {
  const { icon, className } = types[type];
  return (
    <div
      role={type === "error" ? "alert" : "status"}
      data-slot="toast"
      data-type={type}
      className="flex w-[360px] max-w-full items-start gap-space-3 rounded-xl border border-border bg-background px-space-4 py-space-3-5 shadow-md"
    >
      <span data-slot="toast-icon" data-toast-icon={icon} className={`flex shrink-0 ${className}`}>
        <Icon name={icon} size={20} />
      </span>
      <div data-slot="toast-text" className="flex min-w-px flex-1 flex-col gap-space-0-5">
        <p
          data-slot="toast-title"
          className="font-display text-[14px] leading-[17px] font-semibold tracking-[-0.14px] text-foreground [font-variation-settings:'opsz'_14,'wdth'_100]"
        >
          {title}
        </p>
        {description ? (
          <p data-slot="toast-description" className="text-caption leading-4 text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {action ? (
        <button
          type="button"
          data-slot="toast-action"
          onClick={action.onClick}
          disabled={actionDisabled}
          className={`shrink-0 cursor-pointer disabled:cursor-not-allowed disabled:opacity-50 text-label-strong leading-[19px] whitespace-nowrap text-foreground ${focus}`}
        >
          {action.label}
        </button>
      ) : null}
      {onDismiss ? (
        <button
          type="button"
          data-slot="toast-close"
          aria-label="Dismiss notification"
          onClick={onDismiss}
          className={`flex shrink-0 cursor-pointer text-muted-foreground ${focus}`}
        >
          <Icon name="cancel-01" size={16} />
        </button>
      ) : null}
    </div>
  );
}
