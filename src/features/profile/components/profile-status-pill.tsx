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
 * Live hero availability pill (Figma "Status badge" `2019:1845` / `65:1610`, admin `96:2750`): `● Open to work` or
 * `● Currently at <Company>`. 28 high: padding 5/12/5/10, gap 8, `brand-subtle` fill, 1px `brand-border`, full
 * radius; the 8px `success` live dot with Halo/success (3px spread, #22C55E at 30%); Label/XSmall `brand-foreground`
 * text in a 16px line box (Figma rounds the auto line height).
 */
export function ProfileStatusPill({
  showStatusBadge,
  openToWork,
  currentCompany,
  fallbackText,
}: {
  showStatusBadge: boolean;
  openToWork: boolean;
  currentCompany?: string | null;
  /** Admin editor preview fallback hint when Experience slice isn't wired yet. */
  fallbackText?: string | null;
}) {
  const text =
    resolveStatusBadgeText({ showStatusBadge, openToWork, currentCompany }) ??
    (showStatusBadge ? fallbackText ?? null : null);

  if (!text) return null;

  return (
    <span
      data-slot="profile-status-pill"
      className="inline-flex w-fit items-center gap-space-2 rounded-full border border-brand-border bg-brand-subtle py-[5px] pr-space-3 pl-space-2-5 text-label-xsmall leading-4 whitespace-nowrap text-brand-foreground forced-colors:outline forced-colors:outline-1 forced-colors:outline-[CanvasText]"
    >
      <span
        data-slot="profile-status-dot"
        className="size-2 shrink-0 rounded-full bg-success shadow-[0_0_0_3px_color-mix(in_srgb,var(--success)_30%,transparent)]"
        aria-hidden="true"
      />
      <span>{text}</span>
    </span>
  );
}

