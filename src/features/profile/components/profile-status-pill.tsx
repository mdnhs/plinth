export function resolveStatusBadgeText({
  showStatusBadge,
  openToWork,
  currentCompany,
}: {
  showStatusBadge: boolean;
  openToWork: boolean;
  currentCompany?: string | null;
}): string | null {
  if (!showStatusBadge) return null;
  if (openToWork) return "Open to work";
  if (currentCompany?.trim()) return `Currently at ${currentCompany.trim()}`;
  return null;
}

/**
 * Availability pill: `● Open to work` or `● Currently at <Company>`, 28 high, `brand-subtle` fill, 1px `brand-border`,
 * full radius, `brand-foreground` text and the 8px `success` dot.
 * - `hero` (Figma "Status badge" `2019:1845` / `65:1610`): padding 5/12/5/10, gap 8, Label/XSmall in a 16px line box,
 *   the dot with Halo/success (3px spread, #22C55E at 30%).
 * - `admin` (editor "Badge preview" `96:2750`): padding 4/10, gap 6, Label/Small in an 18px line box, no halo.
 */
export function ProfileStatusPill({
  showStatusBadge,
  openToWork,
  currentCompany,
  fallbackText,
  variant = "hero",
}: {
  showStatusBadge: boolean;
  openToWork: boolean;
  currentCompany?: string | null;
  /** Admin editor preview fallback hint when Experience slice isn't wired yet. */
  fallbackText?: string | null;
  /** `hero` = the public hero badge (`2019:1845`); `admin` = the editor's Badge preview (`96:2750`). */
  variant?: "hero" | "admin";
}) {
  const text =
    resolveStatusBadgeText({ showStatusBadge, openToWork, currentCompany }) ??
    (showStatusBadge ? (fallbackText ?? null) : null);

  if (!text) return null;

  return (
    <span
      data-slot="profile-status-pill"
      data-variant={variant}
      className={`inline-flex w-fit items-center rounded-full border border-brand-border bg-brand-subtle whitespace-nowrap text-brand-foreground forced-colors:outline forced-colors:outline-1 forced-colors:outline-[CanvasText] ${
        variant === "admin"
          ? "gap-space-1-5 px-space-2-5 py-space-1 text-label-small leading-[18px]"
          : "gap-space-2 py-[5px] pr-space-3 pl-space-2-5 text-label-xsmall leading-4"
      }`}
    >
      <span
        data-slot="profile-status-dot"
        className={`relative size-2 shrink-0 rounded-full bg-success ${
          variant === "hero"
            ? "shadow-[0_0_0_3px_color-mix(in_srgb,var(--success)_30%,transparent)]"
            : ""
        }`}
        aria-hidden="true"
      >
        {variant === "hero" ? (
          <span className="absolute inset-0 animate-ping rounded-full bg-success opacity-60 motion-reduce:hidden" />
        ) : null}
      </span>
      <span>{text}</span>
    </span>
  );
}
