import { toast } from "@/shared/ui/toast";
import type { AdminFetchResult } from "./admin-fetch";

type ErrorResult = Extract<AdminFetchResult<unknown>, { ok: false }>;

/**
 * Surfaces API failure states through the shared `<Toaster />` using the OD-60 / ADM-065 copy. Validation
 * and unauthorized responses are handled inline and by redirect respectively, so they emit no toast.
 */
export function showApiErrorToast(
  result: ErrorResult,
  handlers: {
    onReload?: () => void;
    onRetry?: () => void;
    /** What changed in the other tab, for the 409 copy ("This role", "The list order"); default "These settings". */
    subject?: string;
  } = {},
): void {
  if (result.kind === "validation" || result.kind === "unauthorized") return;

  if (result.kind === "version_conflict") {
    toast({
      type: "error",
      title: `${handlers.subject ?? "These settings"} changed in another tab. Reload to see the latest.`,
      action: handlers.onReload ? { label: "Reload", onClick: handlers.onReload } : undefined,
    });
    return;
  }

  if (result.kind === "rate_limited") {
    const minutes = Math.max(1, Math.ceil(result.retryAfterSeconds / 60));
    toast({
      type: "error",
      title:
        minutes === 1
          ? "Too many attempts. Try again in 1 minute."
          : `Too many attempts. Try again in ${minutes} minutes.`,
    });
    return;
  }

  toast({
    type: "error",
    title: "Couldn't save changes",
    description: "Check your connection and try again.",
    action: handlers.onRetry ? { label: "Retry", onClick: handlers.onRetry } : undefined,
  });
}
