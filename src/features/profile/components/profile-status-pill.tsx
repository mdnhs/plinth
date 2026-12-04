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

/** Live hero availability pill (`96:2750` / `2019:1845`): `● Open to work` or `● Currently at <Company>`. */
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
      className="inline-flex w-fit items-center gap-space-1-5 rounded-full border border-success-border bg-success-subtle px-space-2-5 py-1 text-label-small leading-4 text-brand-foreground forced-colors:outline forced-colors:outline-1 forced-colors:outline-[CanvasText]"
    >
      <span className="size-2 shrink-0 rounded-full bg-success" aria-hidden="true" />
      <span>{text}</span>
    </span>
  );
}

